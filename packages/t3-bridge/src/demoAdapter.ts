import {
  type Ask,
  type AskAnswers,
  createStandSummary,
  type T3BrowserTab,
  type T3DeviceSession,
  type T3HostSummary,
  type T3InteractionMode,
  type T3Message,
  type T3ModelSelection,
  type T3Project,
  type T3ProviderDescriptor,
  type T3ReadThreadResult,
  type T3RuntimeMode,
  type T3SendMode,
  type T3SubagentNode,
  type T3ThreadConfig,
  type T3ThreadSummary,
  type UploadAttachmentInput,
} from "@t3-office/protocol";
import type { T3HostAdapter } from "./adapter.ts";
import { DeviceHubError, type DeviceActionResult } from "./deviceHubClient.ts";
import type { T3HttpResponse } from "./transport.ts";
import type { ActiveVoiceStream, LiveVoiceCallbacks } from "./voiceClient.ts";

const DEMO_REMARKS = [
  "The tests are green, but nobody has tried it on a slow laptop yet. I would do that before we ship.",
  "I agree about the laptop. The new buffer needs 0.4 ms per frame here, so I expect no trouble there.",
  "Then I check it on the laptop today, and we ship tomorrow morning if it stays under a millisecond.",
];

function findDemoRemark(text: string, turn: number): string | null {
  return text.startsWith("[T3 Office]") ? DEMO_REMARKS[(turn >> 1) % DEMO_REMARKS.length]! : null;
}

const DEMO_ASKS: readonly { readonly wish: RegExp; readonly ask: Ask }[] = [
  {
    wish: /\bask me\b/i,
    ask: {
      kind: "question",
      id: "demo-question",
      questions: [
        {
          id: "cache",
          header: "Cache",
          question: "Where should the thumbnails be cached?",
          options: [
            { label: "In memory", description: "Fast, gone after a restart" },
            { label: "On disk", description: "Slower, survives a restart" },
          ],
          multiSelect: false,
          allowCustomAnswer: true,
        },
      ],
    },
  },
  {
    wish: /\bneed approval\b/i,
    ask: { kind: "approval", id: "demo-approval", prompt: "pnpm install --frozen-lockfile" },
  },
];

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

const DEMO_SVG_ARCH = `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="360" viewBox="0 0 640 360">
  <rect width="640" height="360" rx="16" fill="#0b0d12"/>
  <rect x="24" y="24" width="592" height="44" rx="10" fill="#151923" stroke="#272c3a"/>
  <text x="44" y="51" fill="#e5e7eb" font-family="sans-serif" font-size="16" font-weight="600">Spatial Office Pipeline · 60fps Scene Graph</text>
  <rect x="36" y="96" width="164" height="216" rx="12" fill="#11151f" stroke="#272c3a"/>
  <text x="54" y="130" fill="#93c5fd" font-family="sans-serif" font-size="14" font-weight="600">T3 MCP Bridge</text>
  <rect x="54" y="150" width="128" height="14" rx="4" fill="#1f2937"/>
  <rect x="54" y="176" width="104" height="14" rx="4" fill="#1f2937"/>
  <rect x="238" y="96" width="164" height="216" rx="12" fill="#11151f" stroke="#272c3a"/>
  <text x="256" y="130" fill="#a7f3d0" font-family="sans-serif" font-size="14" font-weight="600">Office Server</text>
  <rect x="256" y="150" width="128" height="14" rx="4" fill="#1f2937"/>
  <rect x="256" y="176" width="112" height="14" rx="4" fill="#1f2937"/>
  <rect x="440" y="96" width="164" height="216" rx="12" fill="#11151f" stroke="#272c3a"/>
  <text x="458" y="130" fill="#e5e7eb" font-family="sans-serif" font-size="14" font-weight="600">WebGL Canvas</text>
  <rect x="458" y="150" width="128" height="14" rx="4" fill="#1f2937"/>
  <rect x="458" y="176" width="96" height="14" rx="4" fill="#1f2937"/>
</svg>`;

const DEMO_SVG_BROWSER = `<svg xmlns="http://www.w3.org/2000/svg" width="960" height="600" viewBox="0 0 960 600">
  <rect width="960" height="600" fill="#0d1017"/>
  <rect width="960" height="48" fill="#141822"/>
  <circle cx="24" cy="24" r="6" fill="#475569"/>
  <circle cx="44" cy="24" r="6" fill="#475569"/>
  <circle cx="64" cy="24" r="6" fill="#475569"/>
  <rect x="110" y="11" width="420" height="26" rx="6" fill="#0b0d12" stroke="#252b3b"/>
  <text x="126" y="29" fill="#9ca3af" font-family="monospace" font-size="13">http://localhost:5173/dashboard</text>
  <rect x="40" y="80" width="240" height="480" rx="12" fill="#121620" stroke="#1f2533"/>
  <rect x="304" y="80" width="616" height="210" rx="12" fill="#121620" stroke="#1f2533"/>
  <text x="332" y="128" fill="#f3f4f6" font-family="sans-serif" font-size="22" font-weight="600">Live Preview Workspace</text>
  <text x="332" y="160" fill="#9ca3af" font-family="sans-serif" font-size="15">Connected to local dev server · Hot reload active</text>
  <rect x="304" y="314" width="296" height="246" rx="12" fill="#121620" stroke="#1f2533"/>
  <rect x="624" y="314" width="296" height="246" rx="12" fill="#121620" stroke="#1f2533"/>
</svg>`;

const DEMO_SVG_DEVICE = `<svg xmlns="http://www.w3.org/2000/svg" width="420" height="860" viewBox="0 0 420 860">
  <rect width="420" height="860" fill="#0b0d12"/>
  <rect x="148" y="22" width="124" height="26" rx="13" fill="#161a24"/>
  <text x="32" y="102" fill="#f8fafc" font-family="sans-serif" font-size="26" font-weight="600">T3 Companion</text>
  <text x="32" y="132" fill="#94a3b8" font-family="sans-serif" font-size="16">Android 15 · Pixel 9 Pro</text>
  <rect x="28" y="164" width="364" height="196" rx="18" fill="#141822" stroke="#252b3b"/>
  <text x="52" y="210" fill="#e2e8f0" font-family="sans-serif" font-size="18" font-weight="600">Voice Bridge Connected</text>
  <text x="52" y="242" fill="#94a3b8" font-family="sans-serif" font-size="15">Latency 22ms · 48kHz PCM</text>
  <rect x="52" y="276" width="144" height="44" rx="10" fill="#e5e7eb"/>
  <text x="82" y="304" fill="#0b0d12" font-family="sans-serif" font-size="15" font-weight="600">Push to Talk</text>
  <rect x="28" y="384" width="364" height="132" rx="18" fill="#141822" stroke="#252b3b"/>
  <rect x="28" y="540" width="364" height="132" rx="18" fill="#141822" stroke="#252b3b"/>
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
  readonly #browserTabs = new Map<string, T3BrowserTab[]>();
  readonly #devices = new Map<string, T3DeviceSession[]>();
  readonly #configs = new Map<string, T3ThreadConfig>();
  readonly #asks = new Map<string, Ask>();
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
      mediaCount: 2,
      browserTabCount: 2,
      deviceCount: 1,
      stands: ["media", "browser", "device"],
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
          {
            id: "demo-arch",
            name: "spatial-architecture.svg",
            mimeType: "image/svg+xml",
            url: "/api/hosts/demo-t3/asset?path=%2Fdemo%2Farchitecture.svg",
            kind: "image",
          },
        ],
        toolName: null,
        status: "completed",
      },
    ]);

    this.#browserTabs.set("thread-office-ui", [
      {
        id: "demo-tab-1",
        title: "T3 Office Live Preview",
        url: "http://localhost:5173/dashboard",
        screenshotUrl: "/demo/browser-preview.svg",
        active: true,
        loading: false,
        viewport: { width: 1280, height: 800 },
        updatedAt: now,
      },
      {
        id: "demo-tab-2",
        title: "Voice Pipeline Docs",
        url: "http://localhost:5173/docs/voice",
        screenshotUrl: "/demo/architecture.svg",
        active: false,
        loading: false,
        viewport: { width: 1280, height: 800 },
        updatedAt: now,
      },
    ]);

    this.#devices.set("thread-office-ui", [
      {
        id: "emulator-5554",
        hostId: "local",
        name: "Pixel 9 Pro",
        platform: "android",
        osVersion: "Android 15.0",
        status: "booted",
        physical: false,
        screenshotUrl: "/demo/device-screen.svg",
        updatedAt: now,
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
        localSpeechReady: true,
        ttsAvailable: false,
        projects: this.#projects,
        providers: this.#providers,
        threadsCount: threads.length,
        lastError: null,
      },
      threads,
    };
  }

  async readThread(threadId: string): Promise<T3ReadThreadResult> {
    const thread = this.#threads.get(threadId);
    const messages = this.#messages.get(threadId) ?? [];
    const browserTabs = this.#browserTabs.get(threadId) ?? [];
    const devices = this.#devices.get(threadId) ?? [];
    const mediaCount = messages.reduce(
      (sum, msg) =>
        sum +
        msg.attachments.filter(
          (att) => att.kind === "image" || att.kind === "video" || att.kind === "audio",
        ).length,
      0,
    );
    return {
      messages,
      subagents: thread?.subagents ?? [],
      activity: [],
      browserTabs,
      devices,
      standSummary: createStandSummary({
        mediaCount,
        browserTabCount: browserTabs.length,
        deviceCount: devices.length,
      }),
      threadStatus: thread?.status ?? null,
      threadConfig: this.#configs.get(threadId) ?? null,
      pendingRequestCount: this.#asks.has(threadId) ? 1 : 0,
    };
  }

  async listAsks(threadId: string): Promise<readonly Ask[]> {
    const ask = this.#asks.get(threadId);
    return ask ? [ask] : [];
  }

  async answerAsk(threadId: string, _askId: string, answers: AskAnswers): Promise<void> {
    this.#asks.delete(threadId);
    await this.sendMessage(threadId, Object.values(answers).flat().join(", "), "auto");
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
      text: findDemoRemark(text, this.#counter) ?? `Received (${mode}): "${text}"${
        uploadedAttachments.length > 0 ? ` + ${uploadedAttachments.length} attachment(s)` : ""
      }. Connect your real T3 Code host in the top bar to execute against your codebase.`,
      createdAt: new Date().toISOString(),
      attachments: [],
      toolName: null,
      status: "completed",
    });
    this.#messages.set(threadId, list);
    const wanted = DEMO_ASKS.find(({ wish }) => wish.test(text));
    if (wanted) this.#asks.set(threadId, { ...wanted.ask, id: `${wanted.ask.id}-${this.#counter++}` });
  }

  async launchThread(options: {
    projectId?: string | null;
    title: string;
    message?: string;
    attachments?: readonly UploadAttachmentInput[];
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
    this.#messages.set(id, []);
    if (options.message?.trim() || options.attachments?.length) {
      await this.sendMessage(id, options.message ?? "", "auto", options.attachments);
    }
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

  async archiveThread(threadId: string): Promise<void> {
    this.#threads.delete(threadId);
  }

  async unarchiveThread(_threadId: string): Promise<void> {}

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

  async openDeviceMjpegStream(): Promise<Response> {
    throw new DeviceHubError("Live device video requires a connected T3 Code host.", 501);
  }

  async captureDeviceScreenshot(): Promise<{ readonly bytes: Uint8Array; readonly contentType: string }> {
    return {
      bytes: new TextEncoder().encode(DEMO_SVG_PREVIEW),
      contentType: "image/svg+xml",
    };
  }

  async sendDeviceAction(): Promise<DeviceActionResult> {
    return { ok: true };
  }

  async proxyAsset(assetPath: string): Promise<T3HttpResponse> {
    if (assetPath.includes("chart.svg")) {
      return {
        status: 200,
        headers: { "content-type": "image/svg+xml" },
        body: new TextEncoder().encode(DEMO_SVG_PREVIEW),
      };
    }
    if (assetPath.includes("architecture.svg")) {
      return {
        status: 200,
        headers: { "content-type": "image/svg+xml" },
        body: new TextEncoder().encode(DEMO_SVG_ARCH),
      };
    }
    if (assetPath.includes("browser-preview.svg")) {
      return {
        status: 200,
        headers: { "content-type": "image/svg+xml" },
        body: new TextEncoder().encode(DEMO_SVG_BROWSER),
      };
    }
    if (assetPath.includes("device-screen.svg")) {
      return {
        status: 200,
        headers: { "content-type": "image/svg+xml" },
        body: new TextEncoder().encode(DEMO_SVG_DEVICE),
      };
    }
    return {
      status: 404,
      headers: { "content-type": "text/plain" },
      body: new TextEncoder().encode("Not found"),
    };
  }
}
