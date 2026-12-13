import type {
  T3ActivityItem,
  T3HostMode,
  T3HostSummary,
  T3Message,
  T3Project,
  T3SendMode,
  T3SubagentNode,
  T3ThreadStatus,
  T3ThreadSummary,
  UploadAttachmentInput,
} from "@t3-office/protocol";
import { T3AssetClient, type T3AssetLookup } from "./assetClient.ts";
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
  readThread(threadId: string): Promise<{
    messages: T3Message[];
    subagents: T3SubagentNode[];
    activity: T3ActivityItem[];
    threadStatus: T3ThreadStatus | null;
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
    scratch?: boolean;
    worktree?: boolean;
  }): Promise<string>;
  settleThread(threadId: string): Promise<void>;
  startVoiceStream(callbacks: LiveVoiceCallbacks): Promise<ActiveVoiceStream>;
  synthesizeSpeech(text: string): Promise<{ mimeType: string; bytes: Uint8Array }>;
  proxyAsset(assetPath: string, rangeHeader?: string): Promise<T3HttpResponse>;
  resolveAssetUrl(lookup: T3AssetLookup): Promise<string>;
}

export class LiveT3HostAdapter implements T3HostAdapter {
  readonly id: string;
  readonly name: string;
  readonly ownerName: string;
  readonly mode: T3HostMode;
  readonly #transport: T3Transport;
  readonly #mcp: T3McpClient;
  readonly #voice: T3VoiceClient;
  readonly #assets: T3AssetClient;
  #projects: T3Project[] = [];
  #speechAvailable = false;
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
    this.#assets = new T3AssetClient(options.transport);
  }

  async refresh(): Promise<{ summary: T3HostSummary; threads: T3ThreadSummary[] }> {
    try {
      const [projects, voiceCaps] = await Promise.all([
        this.#mcp.listProjects(),
        this.#voice.probeCapabilities(),
      ]);
      this.#projects = projects;
      this.#speechAvailable = voiceCaps.speechAvailable;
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
          ttsAvailable: this.#ttsAvailable,
          projects,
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
          ttsAvailable: this.#ttsAvailable,
          projects: this.#projects,
          threadsCount: 0,
          lastError: message,
        },
        threads: [],
      };
    }
  }

  readThread(threadId: string): Promise<{
    messages: T3Message[];
    subagents: T3SubagentNode[];
    activity: T3ActivityItem[];
    threadStatus: T3ThreadStatus | null;
  }> {
    return this.#mcp.readThread(threadId);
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
    scratch?: boolean;
    worktree?: boolean;
  }): Promise<string> {
    return this.#mcp.launchThread(options);
  }

  settleThread(threadId: string): Promise<void> {
    return this.#mcp.settleThread(threadId);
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
}
