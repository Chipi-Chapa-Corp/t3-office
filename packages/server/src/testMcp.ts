import http from "node:http";
import type { AddressInfo } from "node:net";
import { text } from "node:stream/consumers";
import { expect } from "vitest";

interface ToolResult<T> {
  readonly isError?: boolean;
  readonly content: ReadonlyArray<{ readonly text: string }>;
  readonly structuredContent: T;
}

export async function callMcp(
  port: number,
  body: unknown,
  headers: Record<string, string> = {},
): Promise<{ status: number; json: unknown }> {
  const res = await fetch(`http://127.0.0.1:${port}/mcp`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...headers,
    },
    body: JSON.stringify(body),
  });
  const answer = await res.text();
  return {
    status: res.status,
    json: answer ? JSON.parse(answer) : null,
  };
}

async function requestOffice<T>(port: number, method: string, params: object, ownerToken: string | undefined): Promise<T> {
  const { status, json } = await callMcp(
    port,
    { jsonrpc: "2.0", id: 1, method, params },
    ownerToken === undefined ? {} : { "X-T3-Office-Owner-Token": ownerToken },
  );
  expect(status).toBe(200);
  return (json as { result: T }).result;
}

export const callOfficeTool = <T = Record<string, unknown>>(port: number, name: string, args: object = {}, ownerToken?: string) =>
  requestOffice<ToolResult<T>>(port, "tools/call", { name, arguments: args }, ownerToken);

export const listOfficeTools = async (port: number, ownerToken: string) =>
  (await requestOffice<{ tools: Array<{ name: string }> }>(port, "tools/list", {}, ownerToken)).tools.map(({ name }) => name);

export function answerWithTasks(threadIds: readonly string[]) {
  const updatedAt = new Date().toISOString();
  const answers: Record<string, unknown> = {
    t3_project_list: { projects: [{ id: "project", name: "App", path: "/tmp/app" }] },
    t3_thread_list: {
      threads: threadIds.map((id) => ({ id, projectId: "project", title: `Task ${id}`, status: "running", updatedAt })),
    },
  };
  return (tool: string) => answers[tool] ?? {};
}

export async function startFakeT3Host(token: string, answer: (tool: string, args: Record<string, unknown>) => unknown) {
  const calls: Array<{ name: string; args: Record<string, unknown> }> = [];
  const server = http.createServer(async (req, res) => {
    if (req.headers.authorization !== `Bearer ${token}`) return res.writeHead(401).end();
    if (req.url !== "/mcp" || req.method !== "POST") return res.writeHead(404).end();
    const { id, method, params } = JSON.parse(await text(req));
    let result: unknown = { protocolVersion: "2025-03-26", capabilities: {}, serverInfo: { name: "t3", version: "1" }, tools: [] };
    if (method === "tools/call") {
      const call = { name: params.name, args: params.arguments ?? {} };
      calls.push(call);
      result = { content: [{ type: "text", text: JSON.stringify(answer(call.name, call.args)) }] };
    }
    return res.writeHead(200, { "Content-Type": "application/json" }).end(JSON.stringify({ jsonrpc: "2.0", id, result }));
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  return {
    port: (server.address() as AddressInfo).port,
    calls,
    close: () => new Promise<void>((resolve) => server.close(() => resolve())),
  };
}
