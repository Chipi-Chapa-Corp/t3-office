import {
  type Ask,
  type AskAnswers,
  createStandSummary,
  type OpenPage,
  type T3HostMode,
  type T3HostSummary,
  type T3InteractionMode,
  type T3ModelSelection,
  type T3Project,
  type T3ProviderDescriptor,
  type T3ReadThreadResult,
  type T3RuntimeMode,
  type T3SendMode,
  type T3ThreadSummary,
  type UploadAttachmentInput,
} from "@t3-office/protocol";
import { T3AssetClient, type T3AssetLookup } from "./assetClient.ts";
import { type PageWatch, T3PreviewClient } from "./previewClient.ts";
import { T3Rpc } from "./rpc.ts";
import {
  T3DeviceHubClient,
  type DeviceActionParams,
  type DeviceActionResult,
  type DeviceScreenshotParams,
  type DeviceStreamParams,
} from "./deviceHubClient.ts";
import { T3McpClient } from "./mcpClient.ts";
import type { T3HttpResponse, T3Transport } from "./transport.ts";
import {
  type ActiveVoiceStream,
  type LiveVoiceCallbacks,
  T3VoiceClient,
} from "./voiceClient.ts";

export interface T3HostAdapter {
  readonly id: string;
  readonly name: string;
  readonly ownerName: string;
  readonly mode: T3HostMode;
  refresh(): Promise<{
    summary: T3HostSummary;
    threads: T3ThreadSummary[];
  }>;
  readThread(threadId: string): Promise<T3ReadThreadResult>;
  listPages(threadId: string): Promise<OpenPage[]>;
  watchPage(threadId: string, pageId: string, width: number, onPicture: (jpeg: Uint8Array) => void, onGone: () => void): Promise<PageWatch>;
  readThreadLatest?(threadId: string): Promise<{
    readonly messages: readonly import("@t3-office/protocol").T3Message[];
    readonly threadStatus: import("@t3-office/protocol").T3ThreadStatus | null;
  }>;
  sendMessage(
    threadId: string,
    text: string,
    mode: T3SendMode,
    attachments?: readonly UploadAttachmentInput[],
  ): Promise<void>;
  launchThread(options: {
    projectId?: string | null;
    title: string;
    message?: string;
    attachments?: readonly UploadAttachmentInput[];
    scratch?: boolean;
    worktree?: boolean;
    modelSelection?: T3ModelSelection;
    runtimeMode?: T3RuntimeMode;
    interactionMode?: T3InteractionMode;
  }): Promise<string>;
  listAsks(threadId: string): Promise<readonly Ask[]>;
  answerAsk(threadId: string, askId: string, answers: AskAnswers): Promise<void>;
  configureThread(threadId: string, modelSelection: T3ModelSelection): Promise<void>;
  settleThread(threadId: string): Promise<void>;
  archiveThread(threadId: string): Promise<void>;
  unarchiveThread(threadId: string): Promise<void>;
  listMcpTools?(): Promise<
    Array<{
      readonly name: string;
      readonly description?: string;
      readonly inputSchema?: Record<string, unknown>;
    }>
  >;
  callMcpTool?(name: string, args: Record<string, unknown>): Promise<unknown>;
  startVoiceStream(callbacks: LiveVoiceCallbacks): Promise<ActiveVoiceStream>;
  synthesizeSpeech(text: string): Promise<{ mimeType: string; bytes: Uint8Array }>;
  proxyAsset(assetPath: string, rangeHeader?: string): Promise<T3HttpResponse>;
  resolveAssetUrl(lookup: T3AssetLookup): Promise<string>;
  openDeviceMjpegStream(params: DeviceStreamParams): Promise<Response>;
  captureDeviceScreenshot(
    params: DeviceScreenshotParams,
  ): Promise<{ readonly bytes: Uint8Array; readonly contentType: string }>;
  sendDeviceAction(params: DeviceActionParams): Promise<DeviceActionResult>;
}

const PROJECTS_KEPT_MS = 60_000;

export class LiveT3HostAdapter implements T3HostAdapter {
  readonly id: string;
  readonly name: string;
  readonly ownerName: string;
  readonly mode: T3HostMode;
  readonly #transport: T3Transport;
  readonly #mcp: T3McpClient;
  readonly #voice: T3VoiceClient;
  readonly #assets: T3AssetClient;
  readonly #preview: T3PreviewClient;
  readonly #pageCounts = new Map<string, number>();
  readonly #deviceHub: T3DeviceHubClient;
  #projects: T3Project[] = [];
  #projectsReadAt = 0;
  #providers: T3ProviderDescriptor[] = [];
  #speechAvailable = false;
  #localSpeechReady = false;
  #ttsAvailable = false;

  constructor(options: {
    id: string;
    name: string;
    ownerName: string;
    mode: Exclude<T3HostMode, "demo">;
    transport: T3Transport;
  }) {
    this.id = options.id;
    this.name = options.name;
    this.ownerName = options.ownerName;
    this.mode = options.mode;
    this.#transport = options.transport;
    this.#mcp = new T3McpClient(options.id, options.transport);
    this.#voice = new T3VoiceClient(options.transport);
    const rpc = new T3Rpc(options.transport);
    this.#assets = new T3AssetClient(rpc);
    this.#preview = new T3PreviewClient(options.transport, rpc);
    this.#deviceHub = new T3DeviceHubClient(options.transport, options.transport.baseUrl);
  }

  async #readProjects(): Promise<T3Project[]> {
    if (Date.now() - this.#projectsReadAt < PROJECTS_KEPT_MS) return this.#projects;
    const projects = await this.#mcp.listProjects();
    this.#projectsReadAt = Date.now();
    return projects;
  }

  async refresh(): Promise<{ summary: T3HostSummary; threads: T3ThreadSummary[] }> {
    try {
      const [projects, voiceCaps, providers] = await Promise.all([
        this.#readProjects(),
        this.#voice.probeCapabilities(),
        this.#mcp.getCapabilities(),
      ]);
      this.#projects = projects;
      this.#providers = providers;
      this.#speechAvailable = voiceCaps.speechAvailable;
      this.#localSpeechReady = voiceCaps.localReady;
      this.#ttsAvailable = voiceCaps.ttsAvailable;
      const threads = await this.#mcp.listThreads(projects);
      return {
        summary: {
          id: this.id,
          name: this.name,
          ownerName: this.ownerName,
          mode: this.mode,
          connected: true,
          enabled: true,
          speechAvailable: this.#speechAvailable,
          localSpeechReady: this.#localSpeechReady,
          ttsAvailable: this.#ttsAvailable,
          projects,
          providers,
          threadsCount: threads.length,
          lastError: null,
        },
        threads,
      };
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      return {
        summary: {
          id: this.id,
          name: this.name,
          ownerName: this.ownerName,
          mode: this.mode,
          connected: false,
          enabled: true,
          speechAvailable: this.#speechAvailable,
          localSpeechReady: this.#localSpeechReady,
          ttsAvailable: this.#ttsAvailable,
          projects: this.#projects,
          providers: this.#providers,
          threadsCount: 0,
          lastError: message,
        },
        threads: [],
      };
    }
  }

  async readThread(threadId: string): Promise<T3ReadThreadResult> {
    this.listPages(threadId).catch(() => this.#pageCounts.delete(threadId));
    const thread = await this.#mcp.readThread(threadId);
    return { ...thread, standSummary: createStandSummary({ ...thread.standSummary, browserTabCount: this.#pageCounts.get(threadId) ?? 0 }) };
  }

  async listPages(threadId: string): Promise<OpenPage[]> {
    const pages = await this.#preview.list(threadId);
    this.#pageCounts.set(threadId, pages.length);
    return pages;
  }

  watchPage(threadId: string, pageId: string, width: number, onPicture: (jpeg: Uint8Array) => void, onGone: () => void): Promise<PageWatch> {
    return this.#preview.watch(threadId, pageId, width, onPicture, onGone);
  }

  readThreadLatest(threadId: string): Promise<{
    readonly messages: readonly import("@t3-office/protocol").T3Message[];
    readonly threadStatus: import("@t3-office/protocol").T3ThreadStatus | null;
  }> {
    return this.#mcp.readThreadLatest(threadId);
  }

  sendMessage(
    threadId: string,
    text: string,
    mode: T3SendMode,
    attachments?: readonly UploadAttachmentInput[],
  ): Promise<void> {
    return this.#mcp.sendMessage(threadId, text, mode, attachments);
  }

  launchThread(options: {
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
    return this.#mcp.launchThread(options);
  }

  listAsks(threadId: string): Promise<readonly Ask[]> {
    return this.#mcp.listAsks(threadId);
  }

  answerAsk(threadId: string, askId: string, answers: AskAnswers): Promise<void> {
    return this.#mcp.answerAsk(threadId, askId, answers);
  }

  configureThread(threadId: string, modelSelection: T3ModelSelection): Promise<void> {
    return this.#mcp.configureThread(threadId, modelSelection);
  }

  settleThread(threadId: string): Promise<void> {
    return this.#mcp.settleThread(threadId);
  }

  archiveThread(threadId: string): Promise<void> {
    return this.#mcp.archiveThread(threadId);
  }

  unarchiveThread(threadId: string): Promise<void> {
    return this.#mcp.unarchiveThread(threadId);
  }

  listMcpTools(): Promise<
    Array<{
      readonly name: string;
      readonly description?: string;
      readonly inputSchema?: Record<string, unknown>;
    }>
  > {
    return this.#mcp.listTools();
  }

  callMcpTool(name: string, args: Record<string, unknown>): Promise<unknown> {
    return this.#mcp.callTool(name, args);
  }

  startVoiceStream(callbacks: LiveVoiceCallbacks): Promise<ActiveVoiceStream> {
    return this.#voice.startLiveStream(callbacks);
  }

  synthesizeSpeech(text: string): Promise<{ mimeType: string; bytes: Uint8Array }> {
    return this.#voice.synthesizeSpeechAudio(text);
  }

  proxyAsset(assetPath: string, rangeHeader?: string): Promise<T3HttpResponse> {
    const headers: Record<string, string> = {};
    if (rangeHeader) {
      headers.Range = rangeHeader;
    }
    return this.#transport.request("GET", assetPath, headers);
  }

  resolveAssetUrl(lookup: T3AssetLookup): Promise<string> {
    return this.#assets.createSignedUrl(lookup);
  }

  openDeviceMjpegStream(params: DeviceStreamParams): Promise<Response> {
    return this.#deviceHub.openMjpegStream(params);
  }

  captureDeviceScreenshot(
    params: DeviceScreenshotParams,
  ): Promise<{ readonly bytes: Uint8Array; readonly contentType: string }> {
    return this.#deviceHub.captureScreenshot(params);
  }

  sendDeviceAction(params: DeviceActionParams): Promise<DeviceActionResult> {
    return this.#deviceHub.sendDeviceAction(params);
  }
}
