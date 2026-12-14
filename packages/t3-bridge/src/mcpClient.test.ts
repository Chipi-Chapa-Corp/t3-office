import { describe, expect, it } from "vitest";
import { parseStatus, T3McpClient } from "./mcpClient.ts";
import type { T3HttpResponse, T3SocketHandle, T3Transport } from "./transport.ts";

interface RecordedCall {
  readonly name: string;
  readonly args: Record<string, unknown>;
}

function createMockTransport(
  handler: (toolName: string, args: Record<string, unknown>) => unknown,
): { transport: T3Transport; calls: RecordedCall[] } {
  const calls: RecordedCall[] = [];
  const transport: T3Transport = {
    async request(
      _method: string,
      _path: string,
      _headers: Record<string, string>,
      body?: Uint8Array,
    ): Promise<T3HttpResponse> {
      const parsed = JSON.parse(new TextDecoder().decode(body)) as {
        id: number;
        method: string;
        params?: { name?: string; arguments?: Record<string, unknown> };
      };
      let result: unknown = {};
      if (parsed.method === "initialize") {
        result = { protocolVersion: "2025-03-26", capabilities: {} };
      } else if (parsed.method === "tools/call") {
        const name = parsed.params?.name ?? "";
        const args = parsed.params?.arguments ?? {};
        calls.push({ name, args });
        result = { structuredContent: handler(name, args) };
      }
      return {
        status: 200,
        headers: { "content-type": "application/json" },
        body: new TextEncoder().encode(JSON.stringify({ jsonrpc: "2.0", id: parsed.id, result })),
      };
    },
    async openWebSocket(): Promise<T3SocketHandle> {
      throw new Error("Not implemented");
    },
  };
  return { transport, calls };
}

describe("parseStatus", () => {
  it("normalizes running, completed, and failed synonyms", () => {
    expect(parseStatus("working")).toBe("running");
    expect(parseStatus("in_progress")).toBe("running");
    expect(parseStatus("streaming")).toBe("running");
    expect(parseStatus("active")).toBe("running");
    expect(parseStatus("  WORKING ")).toBe("running");
    expect(parseStatus("done")).toBe("completed");
    expect(parseStatus("succeeded")).toBe("completed");
    expect(parseStatus("success")).toBe("completed");
    expect(parseStatus("error")).toBe("failed");
    expect(parseStatus("errored")).toBe("failed");
    expect(parseStatus("waiting")).toBe("waiting");
    expect(parseStatus("unknown_state")).toBe("idle");
    expect(parseStatus(null)).toBe("idle");
  });
});

describe("T3McpClient.listThreads", () => {
  it("passes settled: false and filters settled, archived, and stale subagents while sorting and capping at 12", async () => {
    const now = Date.now();
    const fiveMinAgo = new Date(now - 5 * 60_000).toISOString();
    const tenMinAgo = new Date(now - 10 * 60_000).toISOString();
    const thirtyMinAgo = new Date(now - 30 * 60_000).toISOString();

    const extraRecentSubs = Array.from({ length: 12 }, (_, idx) => ({
      id: `sub-recent-${idx}`,
      parentThreadId: "main-1",
      title: `Recent Worker ${idx}`,
      status: "completed",
      updatedAt: new Date(now - (idx + 1) * 30_000).toISOString(),
    }));

    const { transport, calls } = createMockTransport((name) => {
      if (name === "t3_thread_list") {
        return {
          threads: [
            {
              id: "main-1",
              projectId: "proj-1",
              title: "Main Room",
              status: "working",
              updatedAt: fiveMinAgo,
            },
            {
              id: "main-settled",
              projectId: "proj-1",
              title: "Settled Room",
              status: "completed",
              settled: true,
              updatedAt: fiveMinAgo,
            },
            {
              id: "main-archived",
              projectId: "proj-1",
              title: "Archived Room",
              status: "idle",
              archived: true,
              updatedAt: fiveMinAgo,
            },
            {
              id: "sub-settled",
              parentThreadId: "main-1",
              title: "Settled Subagent",
              status: "running",
              settled: true,
              updatedAt: fiveMinAgo,
            },
            {
              id: "sub-stale-done",
              parentThreadId: "main-1",
              title: "Old Done Subagent",
              status: "completed",
              updatedAt: thirtyMinAgo,
            },
            {
              id: "sub-stale-cancelled",
              parentThreadId: "main-1",
              title: "Old Cancelled Subagent",
              status: "cancelled",
              updatedAt: thirtyMinAgo,
            },
            {
              id: "sub-failed-old",
              parentThreadId: "main-1",
              title: "Old Failed Subagent",
              status: "error",
              updatedAt: thirtyMinAgo,
            },
            {
              id: "sub-active-old",
              parentThreadId: "main-1",
              title: "Active Subagent Old",
              status: "in_progress",
              updatedAt: tenMinAgo,
            },
            {
              id: "sub-active-new",
              parentThreadId: "main-1",
              title: "Active Subagent New",
              status: "running",
              updatedAt: fiveMinAgo,
            },
            ...extraRecentSubs,
          ],
        };
      }
      return {};
    });

    const client = new T3McpClient("host-1", transport);
    const threads = await client.listThreads([{ id: "proj-1", name: "Repo", path: "/repo" }]);

    expect(calls[0]).toEqual({
      name: "t3_thread_list",
      args: {
        allProjects: true,
        includeSubagents: true,
        settled: false,
        limit: 80,
      },
    });

    expect(threads).toHaveLength(1);
    const main = threads[0]!;
    expect(main.id).toBe("main-1");
    expect(main.status).toBe("running");
    expect(main.subagents).toHaveLength(12);
    expect(main.subagents[0]?.id).toBe("sub-active-new");
    expect(main.subagents[1]?.id).toBe("sub-active-old");
    expect(main.subagents.some((s) => s.id === "sub-settled")).toBe(false);
    expect(main.subagents.some((s) => s.id === "sub-stale-done")).toBe(false);
    expect(main.subagents.some((s) => s.id === "sub-stale-cancelled")).toBe(false);
    expect(main.subagents[2]?.id).toBe("sub-recent-0");
  });

  it("keeps failed subagents even when updated more than 15 minutes ago", async () => {
    const thirtyMinAgo = new Date(Date.now() - 30 * 60_000).toISOString();
    const recent = new Date(Date.now() - 2 * 60_000).toISOString();

    const { transport } = createMockTransport(() => ({
      threads: [
        {
          id: "main-1",
          projectId: "proj-1",
          title: "Main",
          status: "running",
          updatedAt: recent,
        },
        {
          id: "sub-failed",
          parentThreadId: "main-1",
          title: "Failed Worker",
          status: "error",
          updatedAt: thirtyMinAgo,
        },
        {
          id: "sub-recent",
          parentThreadId: "main-1",
          title: "Recent Done Worker",
          status: "done",
          updatedAt: recent,
        },
        {
          id: "sub-old-done",
          parentThreadId: "main-1",
          title: "Stale Done Worker",
          status: "done",
          updatedAt: thirtyMinAgo,
        },
      ],
    }));

    const client = new T3McpClient("host-1", transport);
    const threads = await client.listThreads([]);
    const subIds = threads[0]?.subagents.map((s) => s.id);
    expect(subIds).toEqual(["sub-recent", "sub-failed"]);
    expect(threads[0]?.subagents[1]?.status).toBe("failed");
  });
});

describe("T3McpClient.readThread", () => {
  it("preserves latestReasoning even when 12 tool steps follow it and filters stale activity subagents", async () => {
    const now = Date.now();
    const recentIso = new Date(now - 2 * 60_000).toISOString();
    const staleIso = new Date(now - 30 * 60_000).toISOString();
    const longThought = `Thought: ${"a".repeat(450)}`;

    const toolItems = Array.from({ length: 12 }, (_, idx) => ({
      itemId: `tool-${idx + 1}`,
      runId: "run-latest",
      type: "mcp_tool",
      status: "completed",
      title: `Tool step ${idx + 1}`,
      text: "",
      updatedAt: new Date(now - (12 - idx) * 1000).toISOString(),
    }));

    const { transport } = createMockTransport((name, args) => {
      if (name === "t3_thread_read" && args.view === "messages") {
        return {
          thread: { status: "working", latestRunId: "run-latest" },
          items: [
            {
              itemId: "m1",
              type: "user_message",
              text: "Run diagnostics",
              updatedAt: recentIso,
            },
          ],
        };
      }
      if (name === "t3_thread_read" && args.view === "activity") {
        return {
          thread: { status: "working", latestRunId: "run-latest" },
          items: [
            {
              itemId: "old-run-thought",
              runId: "run-older",
              type: "thinking",
              status: "completed",
              text: "Stale reasoning from previous run",
              updatedAt: staleIso,
            },
            {
              itemId: "thought-1",
              runId: "run-latest",
              type: "agent_reasoning",
              status: "running",
              text: longThought,
              updatedAt: recentIso,
            },
            {
              itemId: "sub-act-settled",
              subagentId: "sub-1",
              childThreadId: "sub-1",
              title: "Settled Sub",
              status: "running",
              settled: true,
              updatedAt: recentIso,
            },
            {
              itemId: "sub-act-stale",
              subagentId: "sub-2",
              childThreadId: "sub-2",
              title: "Old Done Sub",
              status: "completed",
              updatedAt: staleIso,
            },
            {
              itemId: "sub-act-active",
              subagentId: "sub-3",
              childThreadId: "sub-3",
              title: "Active Sub",
              status: "working",
              updatedAt: recentIso,
            },
            ...toolItems,
          ],
        };
      }
      return {};
    });

    const client = new T3McpClient("host-1", transport);
    const result = await client.readThread("thread-1");

    expect(result.threadStatus).toBe("running");
    expect(result.subagents.map((s) => s.id)).toEqual(["sub-3"]);
    expect(result.subagents[0]?.status).toBe("running");

    const reasoning = result.activity.find((item) => item.kind === "reasoning");
    expect(reasoning).toBeDefined();
    expect(reasoning?.id).toBe("thought-1");
    expect(reasoning?.detail?.length).toBe(420);
    expect(reasoning?.detail?.endsWith("…")).toBe(true);

    const toolSteps = result.activity.filter((item) => item.kind === "tool");
    expect(toolSteps).toHaveLength(8);
    expect(toolSteps[0]?.id).toBe("tool-5");
    expect(toolSteps[7]?.id).toBe("tool-12");
  });
});
