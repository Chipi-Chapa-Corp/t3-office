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

describe("T3McpClient lists", () => {
  const answerInPages =
    (key: string, entries: readonly { readonly id: string }[]) =>
    (_name: string, { cursor }: Record<string, unknown>) => {
      const from = Number(cursor ?? 0);
      const end = from + 2;
      return { [key]: entries.slice(from, end), nextCursor: end < entries.length ? end : null };
    };

  it("lists the threads of every page and hangs subagents on parents from other pages", async () => {
    const updatedAt = new Date().toISOString();
    const thread = (id: string, parentThreadId?: string) => ({ id, title: id, projectId: "p", status: "running", updatedAt, parentThreadId });
    const pages = answerInPages("threads", [thread("a"), thread("a-1", "a"), thread("b-1", "b"), thread("b"), thread("c")]);
    const { transport } = createMockTransport(pages);
    const threads = await new T3McpClient("host-1", transport).listThreads([]);
    expect(threads.map(({ id, subagents }) => [id, subagents.map((s) => s.id)])).toEqual([["a", ["a-1"]], ["b", ["b-1"]], ["c", []]]);
  });

  it("lists the projects of every page without the archived ones", async () => {
    const project = (id: string, archivedAt: string | null = null) => ({ id, title: id.toUpperCase(), archivedAt });
    const pages = answerInPages("projects", [project("a"), project("old", "2026-11-02T01:13:47.481Z"), project("b"), project("c"), project("d")]);
    const { transport } = createMockTransport(pages);
    const projects = await new T3McpClient("host-1", transport).listProjects();
    expect(projects.map(({ name }) => name)).toEqual(["A", "B", "C", "D"]);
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

  it("keeps all failed subagents visible regardless of age while pruning stale done subagents", async () => {
    const now = Date.now();
    const recent = new Date(now - 2 * 60_000).toISOString();
    const eighteenMinAgo = new Date(now - 18 * 60_000).toISOString();
    const twentyFiveMinAgo = new Date(now - 25 * 60_000).toISOString();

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
          id: "sub-failed-recent",
          parentThreadId: "main-1",
          title: "Recent Failed Worker",
          status: "error",
          updatedAt: eighteenMinAgo,
        },
        {
          id: "sub-failed-stale",
          parentThreadId: "main-1",
          title: "Stale Failed Worker",
          status: "error",
          updatedAt: twentyFiveMinAgo,
        },
        {
          id: "sub-done-stale",
          parentThreadId: "main-1",
          title: "Stale Done Worker",
          status: "done",
          updatedAt: eighteenMinAgo,
        },
        {
          id: "sub-recent",
          parentThreadId: "main-1",
          title: "Recent Done Worker",
          status: "done",
          updatedAt: recent,
        },
      ],
    }));

    const client = new T3McpClient("host-1", transport);
    const threads = await client.listThreads([]);
    const subIds = threads[0]?.subagents.map((s) => s.id);
    expect(subIds).toEqual(["sub-recent", "sub-failed-recent", "sub-failed-stale"]);
    expect(threads[0]?.subagents[1]?.status).toBe("failed");
    expect(threads[0]?.subagents[2]?.status).toBe("failed");
  });
});

describe("T3McpClient capabilities and configuration", () => {
  it("filters unavailable, unauthenticated, disabled, and empty providers while preserving model options and runtimeModes", async () => {
    const { transport } = createMockTransport((name) => {
      if (name === "orchestrator_capabilities") {
        return {
          providers: [
            {
              providerInstanceId: "claudeAgent",
              driverKind: "claudeAgent",
              displayName: "Claude",
              models: [
                {
                  id: "claude-opus-5-5",
                  label: "Claude Opus 5.5",
                  favorite: true,
                  options: [
                    { id: "effort", values: ["low", "medium", "high"], default: "medium" },
                    { id: "fastMode", values: [false, true] },
                  ],
                },
              ],
              runtimeModes: ["approval-required", "full-access"],
              canRunChildTask: true,
              constraints: [],
            },
            {
              providerInstanceId: "claude-signed-out",
              driverKind: "claudeAgent",
              displayName: "Claude Signed Out",
              models: [{ id: "claude-opus-5-6", label: "Claude Opus 5.6" }],
              canRunChildTask: false,
              constraints: [
                "Claude Code is not signed in. Sign in to Claude Code in this provider's settings, or run `claude auth login`, then try again.",
                "Provider is not authenticated.",
              ],
            },
            {
              providerInstanceId: "blocked-by-flag",
              driverKind: "codex",
              displayName: "Blocked Codex",
              models: [{ id: "gpt-6.3-astra" }],
              canRunChildTask: false,
              constraints: [],
            },
            {
              providerInstanceId: "missing-binary",
              driverKind: "opencode",
              displayName: "Missing Binary",
              models: [{ id: "opencode/big-pickle" }],
              constraints: ["Provider executable is not installed."],
            },
            {
              providerInstanceId: "cursor",
              driverKind: "cursor",
              displayName: "Cursor",
              models: [{ id: "default" }],
              constraints: ["Provider instance is DISABLED."],
            },
            {
              providerInstanceId: "empty-provider",
              driverKind: "empty",
              displayName: "Empty",
              models: [],
              constraints: [],
            },
          ],
        };
      }
      return {};
    });

    const client = new T3McpClient("host-1", transport);
    const providers = await client.getCapabilities();
    expect(providers).toEqual([
      {
        providerInstanceId: "claudeAgent",
        driverKind: "claudeAgent",
        displayName: "Claude",
        models: [
          {
            id: "claude-opus-5-5",
            label: "Claude Opus 5.5",
            favorite: true,
            options: [
              { id: "effort", values: ["low", "medium", "high"], default: "medium" },
              { id: "fastMode", values: [false, true] },
            ],
          },
        ],
        runtimeModes: ["approval-required", "full-access"],
      },
    ]);
  });

  it("configures threads and forwards modelSelection, runtimeMode, and interactionMode on launch", async () => {
    const { transport, calls } = createMockTransport((name) => {
      if (name === "t3_thread_configure") {
        return {
          threadId: "thread-1",
          modelSelection: {
            instanceId: "codex",
            model: "gpt-6.3-astra",
            options: [{ id: "reasoningEffort", value: "high" }],
          },
          runtimeMode: "full-access",
          interactionMode: "plan",
        };
      }
      if (name === "t3_thread_launch") {
        return { threadId: "thread-new-1" };
      }
      return {};
    });

    const client = new T3McpClient("host-1", transport);
    const config = await client.getThreadConfig("thread-1");
    expect(config).toEqual({
      modelSelection: {
        instanceId: "codex",
        model: "gpt-6.3-astra",
        options: { reasoningEffort: "high" },
      },
      runtimeMode: "full-access",
      interactionMode: "plan",
    });

    await client.configureThread("thread-1", {
      provider: "claudeAgent",
      instanceId: "claudeAgent",
      model: "claude-opus-5-5",
      options: { effort: "high", fastMode: true },
    });
    expect(calls[1]).toEqual({
      name: "t3_thread_configure",
      args: {
        threadId: "thread-1",
        modelSelection: {
          provider: "claudeAgent",
          instanceId: "claudeAgent",
          model: "claude-opus-5-5",
          options: { effort: "high", fastMode: true },
        },
      },
    });

    const launchedId = await client.launchThread({
      projectId: "proj-1",
      title: "Configured Room",
      message: "Start planning",
      modelSelection: {
        instanceId: "codex",
        model: "gpt-6.3-astra",
        options: { reasoningEffort: "medium" },
      },
      runtimeMode: "auto-accept-edits",
      interactionMode: "plan",
    });
    expect(launchedId).toBe("thread-new-1");
    expect(calls[2]).toEqual({
      name: "t3_thread_launch",
      args: {
        title: "Configured Room",
        projectId: "proj-1",
        message: "Start planning",
        modelSelection: {
          instanceId: "codex",
          model: "gpt-6.3-astra",
          options: { reasoningEffort: "medium" },
        },
        runtimeMode: "auto-accept-edits",
        interactionMode: "plan",
      },
    });
  });
});

describe("T3McpClient.readThread", () => {
  it("preserves positions, interleaved activity across runs, inline saved attachments, threadConfig, and filters stale activity subagents", async () => {
    const now = Date.now();
    const recentIso = new Date(now - 2 * 60_000).toISOString();
    const staleIso = new Date(now - 30 * 60_000).toISOString();
    const longThought = `Thought: ${"a".repeat(450)}`;

    const toolItems = Array.from({ length: 12 }, (_, idx) => ({
      itemId: `tool-${idx + 1}`,
      position: 20 + idx,
      runId: "run-latest",
      type: "mcp_tool",
      status: "completed",
      title: `Tool step ${idx + 1}`,
      text: "",
      updatedAt: new Date(now - (12 - idx) * 1000).toISOString(),
    }));

    const { transport } = createMockTransport((name, args) => {
      if (name === "t3_thread_configure") {
        return {
          threadId: "thread-1",
          modelSelection: {
            instanceId: "claudeAgent",
            model: "claude-opus-5-5",
            options: { effort: "high" },
          },
          runtimeMode: "full-access",
          interactionMode: "default",
        };
      }
      if (name === "t3_thread_read" && args.view === "messages") {
        return {
          thread: { status: "working", latestRunId: "run-latest" },
          items: [
            {
              itemId: "m1",
              position: 1,
              type: "user_message",
              text: 'Run diagnostics\n[Attached image "shot.png" is saved at: /tmp/shot.png]',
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
              position: 5,
              runId: "run-older",
              type: "thinking",
              status: "completed",
              text: "Earlier reasoning between steering prompts",
              updatedAt: staleIso,
            },
            {
              itemId: "thought-1",
              position: 15,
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
              itemId: "sub-act-stale-failed",
              subagentId: "sub-4",
              childThreadId: "sub-4",
              title: "Old Failed Sub",
              status: "failed",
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
    expect(result.threadConfig).toEqual({
      modelSelection: {
        instanceId: "claudeAgent",
        model: "claude-opus-5-5",
        options: { effort: "high" },
      },
      runtimeMode: "full-access",
      interactionMode: "default",
    });
    expect(result.messages[0]?.position).toBe(1);
    expect(result.messages[0]?.text).toBe("Run diagnostics");
    expect(result.messages[0]?.attachments).toEqual([
      {
        id: "0-saved-0",
        name: "shot.png",
        mimeType: "image/png",
        url: "/tmp/shot.png",
        kind: "image",
      },
    ]);
    expect(result.subagents.map((s) => s.id)).toEqual(["sub-4", "sub-3"]);
    expect(result.subagents[0]?.status).toBe("failed");
    expect(result.subagents[1]?.status).toBe("running");

    const reasoningSteps = result.activity.filter((item) => item.kind === "reasoning");
    expect(reasoningSteps.map((r) => r.id)).toEqual(["old-run-thought", "thought-1"]);
    expect(reasoningSteps[0]?.position).toBe(5);
    expect(reasoningSteps[1]?.position).toBe(15);
    expect(reasoningSteps[1]?.detail?.length).toBe(420);
    expect(reasoningSteps[1]?.detail?.endsWith("…")).toBe(true);

    const toolSteps = result.activity.filter((item) => item.kind === "tool");
    expect(toolSteps).toHaveLength(12);
    expect(toolSteps[0]?.id).toBe("tool-1");
    expect(toolSteps[0]?.position).toBe(20);
    expect(toolSteps[11]?.id).toBe("tool-12");
    expect(toolSteps[11]?.position).toBe(31);
    expect(result.browserTabs).toEqual([]);
    expect(result.devices).toEqual([]);
    expect(result.standSummary).toEqual({
      mediaCount: 1,
      browserTabCount: 0,
      deviceCount: 0,
      stands: [],
    });
  });

  it("keeps media across runs and beyond 48 activity entries", async () => {
    const items = Array.from({ length: 55 }, (_, position) => ({
      itemId: String(position),
      position,
      runId: position < 20 ? "previous" : "latest",
      type: "tool_call",
      text: `/tmp/frame-${position}.png`,
    }));
    const { transport } = createMockTransport((_, args) =>
      args.view === "activity" ? { thread: { latestRunId: "latest" }, items } : {},
    );
    const result = await new T3McpClient("host", transport).readThread("thread");
    expect(result.activity.filter((item) => item.kind === "media").map((item) => item.detail))
      .toEqual(items.map((item) => item.text));
  });

  it("extracts browser tabs, device sessions, closes removed ones, and computes standSummary accurately", async () => {
    const nowIso = new Date().toISOString();
    const { transport } = createMockTransport((name, args) => {
      if (name === "t3_thread_configure") return {};
      if (name === "t3_thread_read" && args.view === "messages") {
        return {
          thread: { status: "running", latestRunId: "run-2" },
          items: [
            {
              itemId: "m-media-1",
              position: 1,
              type: "assistant_message",
              text: "Here are the renders:\n![Chart](/tmp/renders/chart.png)\n![Demo](/tmp/renders/demo.mp4)",
              attachments: [
                {
                  id: "att-1",
                  name: "chart.png",
                  mimeType: "image/png",
                  url: "/tmp/renders/chart.png",
                },
              ],
              updatedAt: nowIso,
            },
          ],
        };
      }
      if (name === "t3_thread_read" && args.view === "activity") {
        return {
          thread: { status: "running", latestRunId: "run-2" },
          items: [
            {
              itemId: "act-browser-1",
              position: 2,
              runId: "run-2",
              type: "mcp_tool",
              toolName: "preview_open",
              title: "preview_open",
              status: "completed",
              text: JSON.stringify({
                tabId: "tab-app",
                url: "http://localhost:5173",
                title: "T3 Office",
                viewport: { width: 1280, height: 800 },
              }),
              updatedAt: nowIso,
            },
            {
              itemId: "act-browser-2",
              position: 3,
              runId: "run-2",
              type: "mcp_tool",
              toolName: "preview_open",
              title: "preview_open",
              status: "completed",
              text: JSON.stringify({
                tabId: "tab-temp",
                target: { kind: "environment-port", port: 4173, path: "/preview" },
              }),
              updatedAt: nowIso,
            },
            {
              itemId: "act-browser-snap",
              position: 4,
              runId: "run-2",
              type: "mcp_tool",
              toolName: "preview_snapshot",
              title: "preview_snapshot",
              status: "completed",
              text: JSON.stringify({
                tabId: "tab-app",
                title: "T3 Office · Studio",
                url: "http://localhost:5173/studio",
                screenshotPath: "/tmp/snaps/studio.png",
              }),
              updatedAt: nowIso,
            },
            {
              itemId: "act-browser-close",
              position: 5,
              runId: "run-2",
              type: "mcp_tool",
              toolName: "t3_preview_close",
              title: "t3_preview_close",
              status: "completed",
              text: JSON.stringify({ tabId: "tab-temp" }),
              updatedAt: nowIso,
            },
            {
              itemId: "act-dev-list",
              position: 6,
              runId: "run-2",
              type: "mcp_tool",
              toolName: "device_list",
              title: "device_list",
              status: "completed",
              text: JSON.stringify({
                devices: [
                  {
                    hostId: "local",
                    id: "emulator-5554",
                    platform: "android",
                    name: "Pixel_9_Pro_API_35",
                    version: "Android 15.0",
                    booted: true,
                    physical: false,
                  },
                  {
                    hostId: "local",
                    id: "unused-sim",
                    platform: "ios",
                    name: "iPhone 16",
                    version: "iOS 18.0",
                    booted: false,
                    physical: false,
                  },
                ],
                open: [],
              }),
              updatedAt: nowIso,
            },
            {
              itemId: "act-dev-open",
              position: 7,
              runId: "run-2",
              type: "mcp_tool",
              toolName: "device_open",
              title: "device_open",
              status: "completed",
              text: JSON.stringify({
                deviceId: "emulator-5554",
                hostId: "local",
              }),
              updatedAt: nowIso,
            },
            {
              itemId: "act-dev-shot",
              position: 8,
              runId: "run-2",
              type: "mcp_tool",
              toolName: "device_screenshot",
              title: "device_screenshot",
              status: "completed",
              text: JSON.stringify({
                deviceId: "emulator-5554",
                screenshotPath: "/tmp/device/pixel-screen.png",
              }),
              updatedAt: nowIso,
            },
          ],
        };
      }
      return {};
    });

    const client = new T3McpClient("host-1", transport);
    const result = await client.readThread("thread-stands");

    expect(result.browserTabs).toHaveLength(1);
    expect(result.browserTabs[0]).toMatchObject({
      id: "tab-app",
      title: "T3 Office · Studio",
      url: "http://localhost:5173/studio",
      screenshotUrl: "/tmp/snaps/studio.png",
      active: true,
      viewport: { width: 1280, height: 800 },
    });

    expect(result.devices).toHaveLength(1);
    expect(result.devices[0]).toMatchObject({
      id: "emulator-5554",
      hostId: "local",
      name: "Pixel_9_Pro_API_35",
      platform: "android",
      osVersion: "Android 15.0",
      status: "booted",
      screenshotUrl: "/tmp/device/pixel-screen.png",
    });

    expect(result.standSummary.mediaCount).toBeGreaterThanOrEqual(2);
    expect(result.standSummary.browserTabCount).toBe(1);
    expect(result.standSummary.deviceCount).toBe(1);
    expect(result.standSummary.stands).toEqual(["media", "browser", "device"]);
  });

  it("extracts stand summary counts from top-level fields in listThreads", async () => {
    const nowIso = new Date().toISOString();
    const { transport } = createMockTransport((name) => {
      if (name === "t3_thread_list") {
        return {
          threads: [
            {
              id: "t-rich",
              projectId: "proj-1",
              title: "Rich Thread",
              status: "running",
              updatedAt: nowIso,
              mediaCount: 3,
              previewTabs: [{ tabId: "tab-1", url: "http://localhost:3000" }],
              openDevices: [{ id: "sim-1", name: "iPhone 16 Pro", platform: "ios" }],
            },
            {
              id: "t-one-media",
              projectId: "proj-1",
              title: "Single Media Thread",
              status: "idle",
              updatedAt: nowIso,
              mediaCount: 1,
            },
          ],
        };
      }
      return {};
    });

    const client = new T3McpClient("host-1", transport);
    const threads = await client.listThreads([{ id: "proj-1", name: "Repo", path: "/repo" }]);

    const rich = threads.find((t) => t.id === "t-rich");
    expect(rich?.mediaCount).toBe(3);
    expect(rich?.browserTabCount).toBe(1);
    expect(rich?.deviceCount).toBe(1);
    expect(rich?.stands).toEqual(["media", "browser", "device"]);

    const single = threads.find((t) => t.id === "t-one-media");
    expect(single?.mediaCount).toBe(1);
    expect(single?.stands).toEqual([]);
  });

  it("extracts dynamic_tool device_open with null title and truncated JSON and enriches real device name via device_list", async () => {
    const nowIso = new Date().toISOString();
    const { transport } = createMockTransport((name, args) => {
      if (name === "t3_thread_read" && args.view === "messages") {
        return {
          thread: { status: "completed", latestRunId: "run-61" },
          items: [
            {
              itemId: "m-fwd",
              position: 10,
              type: "user_message",
              senderThreadId: "601c44a0-fb72-4c67-a6ae-2cf0f7a3098d",
              text: "[Artem]: test",
              updatedAt: nowIso,
            },
          ],
        };
      }
      if (name === "t3_thread_read" && args.view === "activity") {
        return {
          thread: { status: "completed", latestRunId: "run-61" },
          items: [
            {
              itemId: "act-close",
              position: 11,
              runId: "run-61",
              type: "dynamic_tool",
              title: null,
              status: "completed",
              text: JSON.stringify({
                toolName: "t3-code.device_close",
                input: { deviceId: "emulator-5554", hostId: "local", shutdown: true },
              }),
              updatedAt: nowIso,
            },
            {
              itemId: "act-open",
              position: 12,
              runId: "run-61",
              type: "dynamic_tool",
              title: null,
              status: "completed",
              text: '{\n  "toolName": "t3-code.device_open",\n  "input": {\n    "deviceId": "Wear_OS_Capoo_API_34",\n    "hostId": "local"\n  },\n  "output": "{\\"device\\":{\\"hostId\\":\\"local\\",\\"id\\":\\"emulator-5554\\",\\"platform\\":\\"android\\",\\"name\\":\\"Wear_OS_Capoo_API_34\\",\\"version\\":\\"Android 14.0\\",\\"booted\\":true,\\"physical\\":false},\\"agentDevice\\":{\\"command\\":\\"/tmp/agent',
              updatedAt: nowIso,
            },
          ],
        };
      }
      if (name === "device_list") {
        return {
          hosts: [{ id: "local", label: "This machine", kind: "local" }],
          devices: [
            {
              hostId: "local",
              id: "emulator-5554",
              platform: "android",
              name: "Wear_OS_Capoo_API_34",
              version: "Android 14.0",
              booted: true,
              physical: false,
            },
          ],
          open: [],
        };
      }
      return {};
    });

    const client = new T3McpClient("host-1", transport);
    const result = await client.readThread("thread-wear");

    expect(result.messages[0]?.senderThreadId).toBe("601c44a0-fb72-4c67-a6ae-2cf0f7a3098d");
    expect(result.devices).toHaveLength(1);
    expect(result.devices[0]).toMatchObject({
      id: "emulator-5554",
      hostId: "local",
      hostLabel: "This machine",
      name: "Wear_OS_Capoo_API_34",
      platform: "android",
      osVersion: "Android 14.0",
      status: "booted",
    });
    expect(result.standSummary.stands).toEqual(["device"]);
  });

  it("filters killed provider subagents matched via child tool UUID or killed role, and marks actively progressing provider subagents as running", async () => {
    const now = Date.now();
    const nowIso = new Date(now).toISOString();
    let activeItemCount = 12;

    const { transport } = createMockTransport((name, args) => {
      if (name === "t3_thread_read" && args.threadId === "mcp:parent-1" && args.view === "messages") {
        return { thread: { status: "running" }, items: [] };
      }
      if (name === "t3_thread_read" && args.threadId === "mcp:parent-1" && args.view === "activity") {
        return {
          thread: { status: "running", activeRunId: "run-1" },
          items: [
            {
              itemId: "inv-1",
              type: "dynamic_tool",
              status: "completed",
              title: "Run invoke_subagent",
              text: JSON.stringify({
                toolName: "invoke_subagent",
                input: { Role: "Shadow Lag Fixer" },
                output: { conversationId: "2cbc3139-9f58-409d-9f60-0ecfdd195f0a" },
              }),
              updatedAt: nowIso,
            },
            {
              itemId: "kill-1",
              type: "dynamic_tool",
              status: "completed",
              title: "Run manage_subagents",
              text: JSON.stringify({
                toolName: "Run manage_subagents",
                input: {
                  Action: "kill",
                  ConversationIds: [
                    "cc179cbc-4a31-4f2c-8bc5-fd4ddc16db9c",
                    "2cbc3139-9f58-409d-9f60-0ecfdd195f0a",
                  ],
                },
              }),
              updatedAt: nowIso,
            },
          ],
        };
      }
      if (
        name === "t3_thread_read" &&
        args.threadId === "thread:subagent:156b5af353a194c6" &&
        args.view === "messages"
      ) {
        return { thread: { status: "idle" }, items: [] };
      }
      if (
        name === "t3_thread_read" &&
        args.threadId === "thread:subagent:156b5af353a194c6" &&
        args.view === "activity"
      ) {
        return {
          thread: { status: "idle" },
          items: [
            {
              itemId:
                "turn-item:provider:antigravity:native-item:provider-instance%3Aantigravity%3Aparent%3Atool%3Acc179cbc-4a31-4f2c-8bc5-fd4ddc16db9c%3Acall_1",
              type: "command_execution",
              status: "completed",
              title: "Ran command",
              text: "ok",
              updatedAt: nowIso,
            },
          ],
        };
      }
      if (name === "t3_thread_list") {
        return {
          threads: [
            {
              threadId: "mcp:parent-1",
              title: "Parent",
              status: "running",
              updatedAt: nowIso,
            },
            {
              threadId: "thread:subagent:156b5af353a194c6",
              parentThreadId: "mcp:parent-1",
              creationSource: "provider",
              title: "Couch MiniGame Bug Fixer",
              status: "idle",
              itemCount: 40,
              updatedAt: nowIso,
            },
            {
              threadId: "thread:subagent:699729a0342cbce6",
              parentThreadId: "mcp:parent-1",
              creationSource: "provider",
              title: "Shadow Lag Fixer",
              status: "idle",
              itemCount: 72,
              updatedAt: nowIso,
            },
            {
              threadId: "thread:subagent:5dba79f74a16c7d2",
              parentThreadId: "mcp:parent-1",
              creationSource: "provider",
              title: "Office Expansion Furniture Fixer",
              status: "idle",
              itemCount: activeItemCount,
              updatedAt: nowIso,
            },
          ],
        };
      }
      return {};
    });

    const client = new T3McpClient("host-1", transport);
    await client.readThread("mcp:parent-1");
    await client.readThread("thread:subagent:156b5af353a194c6");

    const first = await client.listThreads([]);
    expect(first[0]?.subagents.map((s) => s.id)).toEqual(["thread:subagent:5dba79f74a16c7d2"]);
    expect(first[0]?.subagents[0]?.status).toBe("running");

    activeItemCount = 18;
    const second = await client.listThreads([]);
    expect(second[0]?.subagents).toHaveLength(1);
    expect(second[0]?.subagents[0]?.status).toBe("running");
  });
});

describe("T3McpClient session recovery", () => {
  it("re-initializes once and retries concurrent requests when the host rejects a stale Mcp-Session-Id", async () => {
    let activeSessionId = "sess-1";
    let initCalls = 0;
    const seenInitSessionHeaders: Array<string | undefined> = [];

    const transport: T3Transport = {
      async request(_method, _path, headers, body): Promise<T3HttpResponse> {
        const parsed = JSON.parse(new TextDecoder().decode(body)) as {
          id: number;
          method: string;
          params?: { name?: string };
        };
        if (parsed.method === "initialize") {
          initCalls += 1;
          seenInitSessionHeaders.push(headers["Mcp-Session-Id"]);
          return {
            status: 200,
            headers: {
              "content-type": "application/json",
              "mcp-session-id": activeSessionId,
            },
            body: new TextEncoder().encode(
              JSON.stringify({
                jsonrpc: "2.0",
                id: parsed.id,
                result: { protocolVersion: "2025-06-18", capabilities: {} },
              }),
            ),
          };
        }
        if (headers["Mcp-Session-Id"] !== activeSessionId) {
          return {
            status: 404,
            headers: { "content-type": "application/json" },
            body: new TextEncoder().encode(
              JSON.stringify({
                jsonrpc: "2.0",
                id: parsed.id,
                error: {
                  code: -32600,
                  message:
                    "Unknown or expired MCP-Session-Id; send initialize without an MCP-Session-Id header to start a new session",
                },
              }),
            ),
          };
        }
        const toolName = parsed.params?.name;
        const structuredContent =
          toolName === "t3_project_list"
            ? { projects: [{ id: "p-1", name: "t3-office", path: "/repo" }] }
            : { providers: [] };
        return {
          status: 200,
          headers: { "content-type": "application/json" },
          body: new TextEncoder().encode(
            JSON.stringify({
              jsonrpc: "2.0",
              id: parsed.id,
              result: { structuredContent },
            }),
          ),
        };
      },
      async openWebSocket(): Promise<T3SocketHandle> {
        throw new Error("Not implemented");
      },
    };

    const client = new T3McpClient("host-1", transport);
    const initialProjects = await client.listProjects();
    expect(initialProjects).toHaveLength(1);
    expect(initCalls).toBe(1);

    activeSessionId = "sess-2";
    const [projectsAfterRestart, providersAfterRestart] = await Promise.all([
      client.listProjects(),
      client.getCapabilities(),
    ]);

    expect(projectsAfterRestart).toHaveLength(1);
    expect(providersAfterRestart).toEqual([]);
    expect(initCalls).toBe(2);
    expect(seenInitSessionHeaders).toEqual([undefined, undefined]);
  });

  it("does not retry unauthorized 401 responses as stale sessions", async () => {
    let requestCount = 0;
    const transport: T3Transport = {
      async request(_method, _path, _headers, body): Promise<T3HttpResponse> {
        requestCount += 1;
        const parsed = JSON.parse(new TextDecoder().decode(body)) as {
          id: number;
          method: string;
        };
        if (parsed.method === "initialize") {
          return {
            status: 200,
            headers: { "content-type": "application/json", "mcp-session-id": "sess-1" },
            body: new TextEncoder().encode(
              JSON.stringify({ jsonrpc: "2.0", id: parsed.id, result: {} }),
            ),
          };
        }
        return {
          status: 401,
          headers: { "content-type": "application/json" },
          body: new TextEncoder().encode("Unauthorized"),
        };
      },
      async openWebSocket(): Promise<T3SocketHandle> {
        throw new Error("Not implemented");
      },
    };

    const client = new T3McpClient("host-1", transport);
    await expect(client.listProjects()).rejects.toThrow(/HTTP 401/);
    expect(requestCount).toBe(2);
  });
});
