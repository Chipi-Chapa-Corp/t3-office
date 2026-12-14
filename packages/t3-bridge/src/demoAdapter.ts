import type {
  T3ActivityItem,
  T3HostSummary,
  T3InteractionMode,
  T3Message,
  T3ModelSelection,
  T3Project,
  T3ProviderDescriptor,
  T3RuntimeMode,
  T3SendMode,
  T3SubagentNode,
  T3ThreadConfig,
  T3ThreadStatus,
  T3ThreadSummary,
  UploadAttachmentInput,
} from "@t3-office/protocol";
import type { T3HostAdapter } from "./adapter.ts";
import type { T3HttpResponse } from "./transport.ts";
import type { ActiveVoiceStream, LiveVoiceCallbacks } from "./voiceClient.ts";

const DEMO_SVG_PREVIEW = `<svg xmlns="http://www.w3.org/2000/svg" width="520" height="240" viewBox="0 0 520 240">
  <rect width="520" height="240" rx="14" fill="#0f172a"/>
  <rect x="20" y="20" width="480" height="36" rx="8" fill="#1e293b"/>
  <circle cx="40" cy="38" r="6" fill="#38bdf8"/>
  <text x="58" y="43" fill="#e2e8f0" font-family="monospace" font-size="13">Latency p95 before vs after</text>
  <rect x="40" y="135" width="76" height="75" rx="6" fill="#475569"/>
  <text x="56" y="125" fill="#94a3b8" font-family="monospace" font-size="12">184ms</text>
  <rect x="160" y="170" width="76" height="40" rx="6" fill="#22c55e"/>
  <text x="180" y="160" fill="#86efac" font-family="monospace" font-size="12">38ms</text>
  <rect x="280" y="80" width="200" height="130" rx="10" fill="#111827" stroke="#334155"/>
  <text x="298" y="112" fill="#38bdf8" font-family="monospace" font-size="12">T3 Render Preview</text>
  <text x="298" y="138" fill="#cbd5e1" font-family="monospace" font-size="11">4.8x faster frame sync</text>
  <text x="298" y="162" fill="#cbd5e1" font-family="monospace" font-size="11">0 dropped voice chunks</text>
  <text x="298" y="186" fill="#86efac" font-family="monospace" font-size="11">All 24 tests passing</text>
</svg>`;

export class DemoT3HostAdapter implements T3HostAdapter {
  readonly id = "demo-t3";
  readonly name = "Demo T3 Workstation";
  readonly ownerName = "Sandbox";
  readonly mode = "demo" as const;

  readonly #projects: T3Project[] = [
    { id: "proj-core", name: "t3-office", path: "~/Projects/Misc/t3-office" },
    { id: "proj-api", name: "voice-gateway", path: "~/Projects/voice-gateway" },
  ];

  readonly #providers: T3ProviderDescriptor[] = [
    {
      providerInstanceId: "claudeAgent",
      driverKind: "claudeAgent",
      displayName: "Claude",
      models: [
        {
          id: "claude-sonnet-4",
          label: "Claude Sonnet 4",
          options: [{ id: "effort", values: ["low", "medium", "high"], default: "medium" }],
          favorite: true,
        },
        {
          id: "claude-opus-4",
          label: "Claude Opus 4",
          options: [{ id: "effort", values: ["low", "medium", "high"], default: "high" }],
        },
      ],
      runtimeModes: ["approval-required", "auto-accept-edits", "auto", "full-access"],
    },
    {
      providerInstanceId: "codex",
      driverKind: "codex",
      displayName: "Codex",
      models: [
        {
          id: "gpt-5-codex",
          label: "GPT-5 Codex",
          options: [{ id: "reasoningEffort", values: ["low", "medium", "high"], default: "medium" }],
          favorite: true,
        },
      ],
      runtimeModes: ["approval-required", "auto-accept-edits", "auto", "full-access"],
    },
  ];

  readonly #threads = new Map<string, T3ThreadSummary>();
  readonly #messages = new Map<string, T3Message[]>();
  readonly #configs = new Map<string, T3ThreadConfig>();
  #counter = 1;

  constructor() {
    const now = new Date().toISOString();
    const t1Sub1: T3SubagentNode = {
      id: "sub-ui",
      parentThreadId: "thread-office-ui",
      childThreadId: "thread-sub-ui",
      title: "Canvas Renderer",
      role: "Frontend Subagent",
      status: "running",
      writable: true,
      provider: "claude",
      lastActivity: "Tuning cubicle highlight animation",
    };
    const t1Sub2: T3SubagentNode = {
      id: "sub-test",
      parentThreadId: "thread-office-ui",
      childThreadId: "thread-sub-test",
      title: "E2E Verifier",
      role: "QA Subagent",
      status: "completed",
      writable: true,
      provider: "gemini",
      lastActivity: "14/14 proximity & voice tests green",
    };
    this.#threads.set("thread-office-ui", {
      id: "thread-office-ui",
      hostId: this.id,
      projectId: "proj-core",
      projectName: "t3-office",
      title: "Spatial Office & Voice Routing",
      status: "running",
      updatedAt: now,
      model: "claude-sonnet-4",
      provider: "claude",
      branch: "feat/spatial-office",
      lastActivity: "Streaming voice pipeline wired to /ws/voice",
      runtimeMode: "full-access",
      interactionMode: "default",
      subagents: [t1Sub1, t1Sub2],
    });
    this.#configs.set("thread-office-ui", {
      modelSelection: {
        provider: "claudeAgent",
        instanceId: "claudeAgent",
        model: "claude-sonnet-4",
        options: { effort: "medium" },
      },
      runtimeMode: "full-access",
      interactionMode: "default",
    });

    this.#threads.set("thread-api-perf", {
      id: "thread-api-perf",
      hostId: this.id,
      projectId: "proj-api",
      projectName: "voice-gateway",
      title: "Audio Resampler Optimization",
      status: "idle",
      updatedAt: now,
      model: "gpt-5-codex",
      provider: "codex",
      branch: "perf/pcm16-ringbuffer",
      lastActivity: "Waiting for next instruction",
      runtimeMode: "auto",
      interactionMode: "default",
      subagents: [
        {
          id: "sub-bench",
          parentThreadId: "thread-api-perf",
          childThreadId: null,
          title: "Benchmark Worker",
          role: "Profiler",
          status: "completed",
          writable: false,
          provider: "codex",
          lastActivity: "Measured 0.4ms frame overhead",
        },
      ],
    });
    this.#configs.set("thread-api-perf", {
      modelSelection: {
        provider: "codex",
        instanceId: "codex",
        model: "gpt-5-codex",
        options: { reasoningEffort: "medium" },
      },
      runtimeMode: "auto",
      interactionMode: "default",
    });

    this.#messages.set("thread-office-ui", [
      {
        id: "m-1",
        role: "user",
        author: "Artem",
        text: "Wire spatial cubicles so walking into a desk routes PTT straight into that thread.",
        createdAt: now,
        attachments: [],
        toolName: null,
        status: null,
      },
      {
        id: "m-2",
        role: "assistant",
        author: "Main Agent",
        text: "Done! Walking into any Main Desk or Cubicle updates your active target zone and opens the live chat drawer. Here is the latest latency comparison render:",
        createdAt: now,
        attachments: [
          {
            id: "demo-chart",
            name: "latency-comparison.svg",
            mimeType: "image/svg+xml",
            url: "/api/hosts/demo-t3/asset?path=%2Fdemo%2Fchart.svg",
            kind: "image",
          },
        ],
        toolName: null,
        status: "completed",
      },
    ]);

    this.#messages.set("thread-sub-ui", [
      {
        id: "m-sub-1",
        role: "assistant",
        author: "Canvas Renderer",
        text: "Working on crisp 60fps cubicle zones and live speaking rings around avatars. Walk into this cubicle anytime to steer me directly.",
        createdAt: now,
        attachments: [],
        toolName: null,
        status: "running",
      },
    ]);

    this.#messages.set("thread-sub-test", [
      {
        id: "m-sub-2",
        role: "assistant",
        author: "E2E Verifier",
        text: "Verified hallway neutrality, multi-avatar sync, and image attachment uploads. Zero regressions.",
        createdAt: now,
        attachments: [],
        toolName: null,
        status: "completed",
      },
    ]);

    this.#messages.set("thread-api-perf", [
      {
        id: "m-perf-1",
        role: "assistant",
        author: "Main Agent",
        text: "Switched PCM16 downsampling to a zero-allocation ring buffer. Ready for review or next task.",
        createdAt: now,
        attachments: [],
        toolName: null,
        status: "completed",
      },
    ]);
  }

  async refresh(): Promise<{ summary: T3HostSummary; threads: T3ThreadSummary[] }> {
    const threads = Array.from(this.#threads.values());
    return {
      summary: {
        id: this.id,
        name: this.name,
        ownerName: this.ownerName,
        mode: this.mode,
        connected: true,
        enabled: true,
        speechAvailable: true,
        ttsAvailable: false,
        projects: this.#projects,
        providers: this.#providers,
        threadsCount: threads.length,
        lastError: null,
      },
      threads,
    };
  }

  async readThread(threadId: string): Promise<{
    messages: T3Message[];
    subagents: T3SubagentNode[];
    activity: T3ActivityItem[];
    threadStatus: T3ThreadStatus | null;
    threadConfig: T3ThreadConfig | null;
  }> {
    const thread = this.#threads.get(threadId);
    return {
      messages: this.#messages.get(threadId) ?? [],
      subagents: thread?.subagents ?? [],
      activity: [],
      threadStatus: thread?.status ?? null,
      threadConfig: this.#configs.get(threadId) ?? null,
    };
  }

  async sendMessage(
    threadId: string,
    text: string,
    mode: T3SendMode,
    attachments?: readonly UploadAttachmentInput[],
  ): Promise<void> {
    const now = new Date().toISOString();
    const list = this.#messages.get(threadId) ?? [];
    const uploadedAttachments = (attachments ?? []).map((att, index) => ({
      id: `upload-${Date.now()}-${index}`,
      name: att.name,
      mimeType: att.mimeType,
      url: `data:${att.mimeType};base64,${att.base64}`,
      kind: att.mimeType.startsWith("image/") ? ("image" as const) : ("file" as const),
    }));
    list.push({
      id: `u-${Date.now()}-${this.#counter++}`,
      role: "user",
      author: null,
      text,
      createdAt: now,
      attachments: uploadedAttachments,
      toolName: null,
      status: null,
    });
    list.push({
      id: `a-${Date.now()}-${this.#counter++}`,
      role: "assistant",
      author: "Demo Agent",
      text: `Received (${mode}): "${text}"${
        uploadedAttachments.length > 0 ? ` + ${uploadedAttachments.length} attachment(s)` : ""
      }. Connect your real T3 Code host in the top bar to execute against your codebase.`,
      createdAt: new Date().toISOString(),
      attachments: [],
      toolName: null,
      status: "completed",
    });
    this.#messages.set(threadId, list);
  }

  async launchThread(options: {
    projectId?: string | null;
    title: string;
    message?: string;
    scratch?: boolean;
    worktree?: boolean;
    modelSelection?: T3ModelSelection;
    runtimeMode?: T3RuntimeMode;
    interactionMode?: T3InteractionMode;
  }): Promise<string> {
    const id = `thread-custom-${this.#counter++}`;
    const project =
      this.#projects.find((p) => p.id === options.projectId) ?? this.#projects[0]!;
    const now = new Date().toISOString();
    const modelSelection: T3ModelSelection = options.modelSelection ?? {
      provider: "claudeAgent",
      instanceId: "claudeAgent",
      model: "claude-sonnet-4",
    };
    const runtimeMode: T3RuntimeMode = options.runtimeMode ?? "full-access";
    const interactionMode: T3InteractionMode = options.interactionMode ?? "default";
    this.#threads.set(id, {
      id,
      hostId: this.id,
      projectId: project.id,
      projectName: project.name,
      title: options.title,
      status: "idle",
      updatedAt: now,
      model: modelSelection.model,
      provider: modelSelection.instanceId ?? modelSelection.provider ?? "claude",
      branch: options.worktree ? `worktree/${id}` : "main",
      lastActivity: options.message ? `Started: ${options.message.slice(0, 60)}` : "Ready",
      runtimeMode,
      interactionMode,
      subagents: [],
    });
    this.#configs.set(id, {
      modelSelection,
      runtimeMode,
      interactionMode,
    });
    const initial: T3Message[] = [];
    if (options.message && options.message.trim().length > 0) {
      initial.push({
        id: `init-${Date.now()}`,
        role: "user",
        author: null,
        text: options.message,
        createdAt: now,
        attachments: [],
        toolName: null,
        status: null,
      });
    }
    this.#messages.set(id, initial);
    return id;
  }

  async configureThread(threadId: string, modelSelection: T3ModelSelection): Promise<void> {
    const existing = this.#configs.get(threadId);
    const nextConfig: T3ThreadConfig = {
      modelSelection,
      runtimeMode: existing?.runtimeMode ?? "full-access",
      interactionMode: existing?.interactionMode ?? "default",
    };
    this.#configs.set(threadId, nextConfig);
    const thread = this.#threads.get(threadId);
    if (thread) {
      this.#threads.set(threadId, {
        ...thread,
        model: modelSelection.model,
        provider: modelSelection.instanceId ?? modelSelection.provider ?? thread.provider,
      });
    }
  }

  async settleThread(threadId: string): Promise<void> {
    this.#threads.delete(threadId);
    this.#messages.delete(threadId);
    this.#configs.delete(threadId);
  }

  async startVoiceStream(callbacks: LiveVoiceCallbacks): Promise<ActiveVoiceStream> {
    let totalBytes = 0;
    queueMicrotask(() => callbacks.onReady());
    return {
      feedPcm16(chunk: Uint8Array) {
        totalBytes += chunk.byteLength;
        const seconds = (totalBytes / 32_000).toFixed(1);
        callbacks.onTranscript("", `[Demo T3 /ws/voice receiving audio: ${seconds}s]`);
      },
      finish() {
        const seconds = (totalBytes / 32_000).toFixed(1);
        callbacks.onFinished(
          `[Demo STT captured ${seconds}s — connect a live T3 host for real local transcription]`,
        );
      },
      abort() {},
    };
  }

  async synthesizeSpeech(): Promise<{ mimeType: string; bytes: Uint8Array }> {
    throw new Error("TTS requires a live T3 Code host with Read Aloud configured.");
  }

  async resolveAssetUrl(): Promise<string> {
    return "/demo/chart.svg";
  }

  async proxyAsset(assetPath: string): Promise<T3HttpResponse> {
    if (assetPath.includes("chart.svg")) {
      return {
        status: 200,
        headers: { "content-type": "image/svg+xml" },
        body: new TextEncoder().encode(DEMO_SVG_PREVIEW),
      };
    }
    return {
      status: 404,
      headers: { "content-type": "text/plain" },
      body: new TextEncoder().encode("Not found"),
    };
  }
}
