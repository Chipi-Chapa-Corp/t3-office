import http from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { startOfficeServer, type RunningOfficeServer } from "./index.ts";
import { TestSocket } from "./testSocket.ts";

const TOKEN = "tok-alice";

interface ToolResult {
  readonly isError?: boolean;
  readonly content: ReadonlyArray<{ readonly text: string }>;
  readonly structuredContent: Record<string, unknown>;
  readonly tools: ReadonlyArray<{ readonly name: string }>;
}

function startT3Host(): Promise<http.Server> {
  const updatedAt = new Date().toISOString();
  const answers: Record<string, unknown> = {
    t3_project_list: { projects: [{ id: "project", name: "App", path: "/tmp/app" }] },
    t3_thread_list: { threads: [{ id: "room-1", projectId: "project", title: "Task", status: "running", updatedAt }] },
  };
  const server = http.createServer(async (req, res) => {
    let body = "";
    for await (const chunk of req) body += String(chunk);
    if (req.url !== "/mcp") return res.writeHead(404).end();
    const { id, method, params } = JSON.parse(body);
    const result =
      method === "tools/call"
        ? { content: [{ type: "text", text: JSON.stringify(answers[params.name] ?? {}) }] }
        : { protocolVersion: "2025-03-26", capabilities: {}, serverInfo: { name: "t3", version: "1" }, tools: [] };
    return res.writeHead(200, { "Content-Type": "application/json" }).end(JSON.stringify({ jsonrpc: "2.0", id, result }));
  });
  return new Promise((resolve) => server.listen(0, "127.0.0.1", () => resolve(server)));
}

describe("an agent that calls a person over MCP", () => {
  let t3: http.Server;
  let office: RunningOfficeServer;
  let sockets: TestSocket[];

  const mcp = async (method: string, params: object, token = TOKEN) => {
    const res = await fetch(`http://127.0.0.1:${office.port}/mcp`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-T3-Office-Owner-Token": token },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
    });
    return ((await res.json()) as { result: ToolResult }).result;
  };
  const call = (args: object, token?: string) =>
    mcp("tools/call", { name: "office_call_person", arguments: { threadId: "room-1", about: "Ship it?", ...args } }, token);
  const join = async (name: string) => {
    const socket = await TestSocket.connect(office.port);
    sockets.push(socket);
    socket.send({ type: "join", name });
    await socket.waitFor("welcome");
    return socket;
  };

  beforeEach(async () => {
    sockets = [];
    t3 = await startT3Host();
    office = await startOfficeServer({
      port: 0,
      allowPrivateHosts: true,
      initialT3Url: `http://127.0.0.1:${(t3.address() as AddressInfo).port}`,
      initialT3Token: TOKEN,
      initialT3Name: "Alice PC",
      initialT3OwnerName: "Alice",
    });
  });
  afterEach(async () => {
    for (const socket of sockets) socket.close();
    await office.close();
    t3.close();
  });

  it("gets the answer of that person, whom nobody else sees being asked", async () => {
    const alice = await join("Alice");
    const [bob, eve] = [await join("Bob"), await join("Eve")];
    const hostId = await vi.waitFor(() => {
      const host = office.hosts.getHostSummaries().find(({ connected }) => connected);
      if (!host) throw new Error("not yet");
      return host.id;
    }, 8_000);
    alice.send({ type: "pin_thread", hostId, threadId: "room-1" });
    await vi.waitFor(() => expect(office.office.getLayout().rooms).toHaveLength(1), 8_000);

    const answer = call({ person: "bob", context: "All checks pass.", choices: ["Yes", "No"] });
    const { asks } = await bob.waitFor("asks_for_you", (message) => message.asks.length > 0);
    expect(asks[0]!.ask).toMatchObject({ kind: "call", context: "All checks pass.", questions: [{ question: "Ship it?" }] });
    await expect(eve.waitFor("asks_for_you", (message) => message.asks.length > 0, 300)).rejects.toThrow();
    bob.send({ type: "answer_ask", askId: asks[0]!.ask.id, answers: { answer: "Yes" } });
    expect((await answer).structuredContent).toMatchObject({ status: "answered", answer: "Yes" });

    expect((await call({ person: "Bob" })).structuredContent).toMatchObject({ status: "too_often" });
    expect((await call({ person: "Carol" })).structuredContent).toMatchObject({ status: "not_here", peopleHere: ["Alice", "Bob", "Eve"] });
  });

  it("must belong to a connected T3, name one person and be brief", async () => {
    await join("Ann Lee");
    await join("Ann Poe");
    const names = async (token: string) => (await mcp("tools/list", {}, token)).tools.map(({ name }) => name);
    expect(await names(TOKEN)).toContain("office_call_person");
    expect(await names("stranger")).not.toContain("office_call_person");
    expect((await call({ person: "Ann Lee" }, "stranger")).isError).toBe(true);
    expect((await call({ person: "Ann" })).content[0]!.text).toContain("Ann Lee, Ann Poe");
    expect((await call({ person: "Ann Lee", about: "x".repeat(201) })).content[0]!.text).toContain("about");
  });
});
