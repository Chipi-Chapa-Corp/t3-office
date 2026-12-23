import http from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import WebSocket from "ws";
import { ServerMessageSchema, type ClientMessage, type ServerMessage } from "@t3-office/protocol";
import { FakeVoiceCall } from "./discord/fakeVoiceCall.ts";
import { startOfficeServer, type RunningOfficeServer } from "./index.ts";

const discord = vi.hoisted(() => ({ call: null as unknown }));

vi.mock("@discordjs/voice", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  joinVoiceChannel: () => discord.call,
}));

vi.mock("discord.js", async (importOriginal) => {
  const { fakeDiscordClient } = await import("./discord/fakeVoiceCall.ts");
  const original = await importOriginal<typeof import("discord.js")>();
  return {
    ...original,
    Client: fakeDiscordClient(original, new Map([["1", "Alice"]])),
    REST: class {
      setToken() {
        return this;
      }
      async put() {}
    },
  };
});

const TOKEN = "tok-alice";
const PHRASE_MS = 1_500;
const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function tone(durationMs: number, channels: 1 | 2): Buffer {
  const pcm = Buffer.alloc(durationMs * 48 * channels * 2);
  for (let i = 0; i < pcm.length / 2; i += 1) {
    pcm.writeInt16LE(Math.round(Math.sin(Math.floor(i / channels) / 20) * 9_000), i * 2);
  }
  return pcm;
}

async function startT3Host(threadIds: readonly string[]): Promise<{ server: http.Server; launchMessages: readonly string[] }> {
  const launchMessages: string[] = [];
  const answers: Record<string, unknown> = {
    t3_project_list: { projects: [{ id: "project", name: "App", path: "/tmp/app" }] },
    t3_thread_list: {
      threads: threadIds.map((id) => ({
        id,
        projectId: "project",
        title: `Task ${id}`,
        status: "running",
        updatedAt: new Date().toISOString(),
      })),
    },
  };
  const server = http.createServer(async (req, res) => {
    if (req.url !== "/mcp") {
      res.writeHead(404).end();
      return;
    }
    let body = "";
    for await (const chunk of req) body += String(chunk);
    const { id, method, params } = JSON.parse(body);
    if (params?.name === "t3_thread_launch") launchMessages.push(params.arguments.message);
    const result =
      method === "tools/call"
        ? { content: [{ type: "text", text: JSON.stringify(answers[params.name] ?? {}) }] }
        : { protocolVersion: "2025-03-26", capabilities: {}, serverInfo: { name: "t3", version: "1" }, tools: [] };
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ jsonrpc: "2.0", id, result }));
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  return { server, launchMessages };
}

interface McpResult {
  readonly isError?: boolean;
  readonly structuredContent: Record<string, unknown>;
  readonly tools: ReadonlyArray<{ readonly name: string }>;
}

describe("agent speech in a voice call", () => {
  let call: FakeVoiceCall;
  let t3: Awaited<ReturnType<typeof startT3Host>>;
  let office: RunningOfficeServer;
  let browser: WebSocket;
  let hostId: string;
  let messages: ServerMessage[];

  const send = (message: ClientMessage) => browser.send(JSON.stringify(message));

  async function waitFor<T>(find: () => T | null | undefined | false): Promise<T> {
    return vi.waitFor(() => {
      const found = find();
      if (!found) throw new Error("not yet");
      return found;
    }, { timeout: 8_000, interval: 20 });
  }

  async function mcp(method: string, params: object, token = TOKEN) {
    const res = await fetch(`http://127.0.0.1:${office.port}/mcp`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-T3-Office-Owner-Token": token },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
    });
    return ((await res.json()) as { result: McpResult }).result;
  }

  const useTool = (name: string, args: object, token?: string) =>
    mcp("tools/call", { name, arguments: args }, token);
  const speak = async (threadId: string, text = "Тесты готовы") =>
    (await useTool("office_speak", { threadId, text })).structuredContent;
  const toolNames = async (token?: string) =>
    (await mcp("tools/list", {}, token)).tools.map((tool) => tool.name);
  const isAudible = () => call.audibleSince(Date.now() - 100).length > 0;

  beforeEach(async () => {
    const realFetch = globalThis.fetch;
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) =>
      String(input).includes("tts.speech.microsoft.com")
        ? new Response(new Uint8Array(tone(PHRASE_MS, 1)))
        : realFetch(input, init),
    );
    call = new FakeVoiceCall();
    discord.call = call;
    t3 = await startT3Host(["open-1", "open-2", "locked", "unpinned"]);
    office = await startOfficeServer({
      port: 0,
      allowPrivateHosts: true,
      discordBotToken: "test",
      azureSpeech: { key: "k", region: "r", voice: "v", enableStt: false },
      initialT3Url: `http://127.0.0.1:${(t3.server.address() as AddressInfo).port}`,
      initialT3Token: TOKEN,
      initialT3Name: "Alice PC",
      initialT3OwnerName: "Alice",
    });
    messages = [];
    browser = new WebSocket(`ws://127.0.0.1:${office.port}/ws/room`);
    browser.on("message", (raw) => messages.push(ServerMessageSchema.parse(JSON.parse(String(raw)))));
    await new Promise((resolve) => browser.once("open", resolve));
    send({ type: "join", name: "Alice" });
    hostId = await waitFor(() => office.hosts.getHostSummaries().find((host) => host.connected)?.id);
    for (const threadId of ["open-1", "open-2", "locked"]) send({ type: "pin_thread", hostId, threadId });
    for (const threadId of ["open-1", "open-2"]) {
      send({ type: "set_room_lock", hostId, threadId, unlocked: true });
    }
    await waitFor(() => office.office.getLayout().rooms.filter((room) => room.unlocked).length === 2);
  });

  afterEach(async () => {
    browser.close();
    await office.close();
    t3.server.close();
    vi.restoreAllMocks();
  });

  const allowSpeech = async () => {
    send({ type: "set_agent_speech_allowed", hostId, allowed: true });
    await waitFor(() => messages.some((m) => m.type === "agent_speech_state" && m.state.allowedHostIds.includes(hostId)));
  };

  it("stays invisible and silent until the host owner turns it on", async () => {
    expect((await toolNames()).filter((name) => /spe(ak|ech)/.test(name))).toEqual([]);
    expect(await speak("open-1")).toMatchObject({ status: "disabled" });
    await pause(2_000);
    expect(call.heard).toEqual([]);
  });

  it("tells newly launched agents about the tool only after the owner turns it on", async () => {
    const launch = () => useTool("office_t3_thread_launch", { hostId, title: "New", message: "Task" });
    await launch();
    await allowSpeech();
    await launch();
    expect(t3.launchMessages.map((message) => message.includes("office_speak"))).toEqual([false, true]);
  });

  it("lets only agents of the consenting owner's open rooms speak", async () => {
    await allowSpeech();
    expect(await toolNames()).toContain("office_speak");
    expect(await toolNames("stranger")).not.toContain("office_speak");
    expect(await speak("locked")).toMatchObject({ status: "private_room" });
    expect(await speak("unpinned")).toMatchObject({ status: "private_room" });
    expect((await useTool("office_speak", { threadId: "open-1", text: "hi" }, "stranger")).isError).toBe(true);
    expect((await useTool("office_speech_pause", { paused: false })).isError).toBe(true);
    expect(await speak("open-1")).toMatchObject({
      status: "queued",
      queue: { paused: false, speakingNow: null, waitingPhrases: 1 },
    });
  });

  it("plays phrases one after another, is cut off by a person and by the pause button, and resumes", async () => {
    await allowSpeech();
    await speak("open-1");
    await speak("open-2");
    await waitFor(isAudible);
    const speaking = messages.findLast((m) => m.type === "agent_speech_state");
    const desk = office.office.getLayout().zones.find((zone) => zone.id === speaking?.state.speaker?.zoneId);
    expect(desk).toMatchObject({ kind: "main_desk", threadId: "open-1" });

    await call.talk("1", tone(400, 2));
    expect(isAudible()).toBe(false);
    await waitFor(isAudible);

    send({ type: "set_agent_speech_paused", paused: true });
    await waitFor(() => messages.some((m) => m.type === "agent_speech_state" && m.state.paused));
    const pausedAt = Date.now();
    await pause(2_500);
    expect(call.audibleSince(pausedAt + 60)).toEqual([]);
    expect((await useTool("office_speech_queue", {})).structuredContent).toMatchObject({
      paused: true,
      speakingNow: null,
      waitingPhrases: 2,
    });

    send({ type: "set_agent_speech_paused", paused: false });
    const resumedAt = Date.now();
    await waitFor(() => {
      const last = messages.findLast((m) => m.type === "agent_speech_state");
      return last?.state.waiting === 0 && last.state.speaker === null;
    });
    const afterResume = call.audibleSince(resumedAt);
    const gaps = afterResume.slice(1).filter((frame, index) => frame.at - afterResume[index]!.at > 1_000);
    expect(gaps).toHaveLength(1);
    expect(afterResume.length * 20).toBeGreaterThan(PHRASE_MS);
  });
});
