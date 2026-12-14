import {
  createDefaultVakhterStatus,
  type T3HostSummary,
  type T3Message,
  type T3ThreadStatus,
  type VakhterPhase,
  type VakhterStatus,
} from "@t3-office/protocol";
import type { T3HostAdapter } from "@t3-office/t3-bridge";
import { cleanTextForSpeech, computePcm16Rms } from "./audioPcm.ts";
import type { DiscordVoiceOutput } from "./adapter.ts";
import { VAKHTER_CUSTOM_WORDS, VakhterHotwordAccumulator } from "./hotwords.ts";
import { synthesizeSpeechLocally } from "./localTts.ts";

const MIN_UTTERANCE_BYTES = 6_400;
const MIN_UTTERANCE_RMS = 0.004;
const MAX_PENDING_UTTERANCES = 8;
const DEFAULT_LISTEN_TIMEOUT_MS = 25_000;
const DEFAULT_PAYLOAD_SUBMIT_TIMEOUT_MS = 4_500;
const DEFAULT_POLL_INTERVAL_MS = 200;
const DEFAULT_TURN_TIMEOUT_MS = 180_000;
const MAX_TRANSIENT_POLL_ERRORS = 3;
const STABLE_NULL_STATUS_POLLS = 3;

const TERMINAL_THREAD_STATUSES = new Set<T3ThreadStatus>([
  "idle",
  "completed",
  "failed",
  "interrupted",
  "cancelled",
  "rolled_back",
]);

export const VAKHTER_SYSTEM_INSTRUCTIONS = [
  "Ты — Вахтёр, голосовой диспетчер команды в живом Discord-звонке внутри T3 Office.",
  "Люди в звонке обращаются к тебе голосом (в сообщениях указаны имена говорящих в формате [Имя]: текст).",
  "КРИТИЧНО ПО ИНСТРУМЕНТАМ: НИКОГДА не используй встроенные локальные t3-code MCP тулы (t3_thread_list, t3_thread_read, t3_thread_send, t3_thread_launch, t3_project_list и т.д.) — они видят только одну локальную машину. ВСЕГДА используй ТОЛЬКО инструменты T3 Office MCP (office_* и office_t3_*), которые видят и управляют T3 всех участников офиса!",
  "Для работы с чатами, тредами, проектами и любыми возможностями T3 любого участника используй office_hosts, office_t3_thread_list, office_t3_thread_read, office_t3_thread_send, office_t3_thread_launch, office_t3_thread_configure, office_t3_thread_organize, office_t3_thread_interrupt, office_t3_project_list, а для остальных тулов T3 (браузер, девайсы, ворктри, PR, CI, делегаты и т.д.) — office_t3_tool_search и office_t3_tool_call.",
  "Для наблюдения и управления картой офиса используй office_overview, office_people, office_games, office_map, office_activity, office_read_furniture, office_place_furniture, office_move_furniture, office_remove_furniture, office_interact_furniture, office_vinyl.",
  "ОБЯЗАТЕЛЬНО перед тем как поставить, передвинуть, повернуть или убрать мебель — ВСЕГДА сначала вызови office_read_furniture, чтобы точно видеть размеры комнаты, занятые зоны, что уже стоит в комнате и точные id мебели!",
  "КРИТИЧНО ПО ФОРМАТУ ОТВЕТА: твой финальный ответ будет сразу озвучен в голосовой канал через TTS. Пиши ТОЛЬКО короткую, естественную, человекочитаемую разговорную речь на языке обращения (обычно 1–3 коротких предложения).",
  "ЗАПРЕЩЕНО в ответе: markdown-разметка, звёздочки, списки, блоки кода, пути к файлам, URL, технические ID тредов и длинные перечисления. Говори по делу, спокойно и живо, как толковый вахтёр на связи.",
].join("\n");

export interface VakhterHostProvider {
  getHostSummaries(): T3HostSummary[];
  getAdapter(hostId: string): T3HostAdapter | null;
}

export interface VakhterSessionOptions {
  readonly enabled: boolean;
  readonly hosts: VakhterHostProvider;
  readonly preferredHostId?: string | null;
  readonly allowedUserIds?: readonly string[];
  readonly allowCloudStt?: boolean;
  readonly listenTimeoutMs?: number;
  readonly pollIntervalMs?: number;
  readonly turnTimeoutMs?: number;
  readonly fallbackSynthesizeSpeech?: (
    text: string,
  ) => Promise<{ mimeType: string; bytes: Uint8Array } | null>;
  readonly onStatusChange?: (status: VakhterStatus) => void;
}

export interface SpeakerUtterance {
  readonly speakerId: string;
  readonly speakerName: string;
  readonly pcm16: Uint8Array;
  readonly startedAt: number;
}

function buildInitialPrompt(commandPrompt: string, channelName: string | null): string {
  const channelLine = channelName ? `Текущий голосовой канал Discord: ${channelName}.` : "";
  return [
    VAKHTER_SYSTEM_INSTRUCTIONS,
    channelLine,
    "",
    "Запрос из голосового звонка:",
    commandPrompt,
  ]
    .filter((line) => line !== undefined)
    .join("\n");
}

function findLatestAssistantMessage(
  messages: readonly T3Message[],
  knownIds: ReadonlySet<string>,
  previousCount: number,
): T3Message | null {
  for (let i = messages.length - 1; i >= 0; i -= 1) {
    const msg = messages[i]!;
    if (msg.role !== "assistant") continue;
    const text = msg.text.trim();
    if (text.length === 0) continue;
    if (!knownIds.has(msg.id) || i >= previousCount) {
      return msg;
    }
  }
  return null;
}

export class VakhterSession {
  readonly #hosts: VakhterHostProvider;
  readonly #preferredHostId: string | null;
  readonly #allowedUserIds: ReadonlySet<string> | null;
  readonly #allowCloudStt: boolean;
  readonly #listenTimeoutMs: number;
  readonly #pollIntervalMs: number;
  readonly #turnTimeoutMs: number;
  readonly #fallbackSynthesizeSpeech: (
    text: string,
  ) => Promise<{ mimeType: string; bytes: Uint8Array } | null>;
  readonly #onStatusChange?: (status: VakhterStatus) => void;
  readonly #hotwords = new VakhterHotwordAccumulator();
  readonly #activeSpeakerNames = new Map<string, string>();
  readonly #bufferingSpeakers = new Set<string>();
  readonly #utteranceQueue: SpeakerUtterance[] = [];

  #output: DiscordVoiceOutput | null = null;
  #status: VakhterStatus;
  #processingQueue = false;
  #turnInFlight = false;
  #listenTimer: ReturnType<typeof setTimeout> | null = null;
  #archiveGen = 0;
  #disposed = false;

  constructor(options: VakhterSessionOptions) {
    this.#hosts = options.hosts;
    this.#preferredHostId = options.preferredHostId ?? null;
    this.#allowedUserIds =
      options.allowedUserIds && options.allowedUserIds.length > 0
        ? new Set(options.allowedUserIds)
        : null;
    this.#allowCloudStt = options.allowCloudStt ?? false;
    this.#listenTimeoutMs = options.listenTimeoutMs ?? DEFAULT_LISTEN_TIMEOUT_MS;
    this.#pollIntervalMs = options.pollIntervalMs ?? DEFAULT_POLL_INTERVAL_MS;
    this.#turnTimeoutMs = options.turnTimeoutMs ?? DEFAULT_TURN_TIMEOUT_MS;
    this.#fallbackSynthesizeSpeech =
      options.fallbackSynthesizeSpeech ?? synthesizeSpeechLocally;
    this.#onStatusChange = options.onStatusChange;
    this.#status = createDefaultVakhterStatus(options.enabled);
  }

  getStatus(): VakhterStatus {
    return this.#status;
  }

  attachChannel(options: {
    readonly guildId: string;
    readonly channelName: string;
    readonly output: DiscordVoiceOutput;
  }): void {
    this.#clearListenTimer();
    this.#hotwords.reset();
    this.#utteranceQueue.length = 0;
    this.#activeSpeakerNames.clear();
    this.#bufferingSpeakers.clear();
    this.#output = options.output;
    const resolvedHost = this.#resolveHost();
    this.#updateStatus({
      connected: true,
      phase: "idle",
      guildId: options.guildId,
      channelName: options.channelName,
      hostId: resolvedHost?.id ?? this.#status.hostId,
      activeSpeakers: [],
      activeTranscript: "",
      lastError: null,
    });
  }

  updateChannelName(channelName: string): void {
    if (!this.#status.connected || this.#status.channelName === channelName) return;
    this.#updateStatus({ channelName });
  }

  #archiveCurrentThread(): void {
    const prevThreadId = this.#status.threadId;
    const prevHostId = this.#status.hostId;
    if (!prevThreadId || !prevHostId) return;
    const adapter = this.#hosts.getAdapter(prevHostId);
    if (!adapter) return;
    void adapter.archiveThread(prevThreadId).catch(() => undefined);
  }

  detachChannel(): void {
    this.#clearListenTimer();
    this.#hotwords.reset();
    this.#utteranceQueue.length = 0;
    this.#activeSpeakerNames.clear();
    this.#bufferingSpeakers.clear();
    this.#output = null;
    this.#archiveCurrentThread();
    this.#updateStatus({
      connected: false,
      phase: "offline",
      guildId: null,
      channelName: null,
      threadId: null,
      activeSpeakers: [],
      activeTranscript: "",
    });
  }

  resetThread(): void {
    this.#clearListenTimer();
    this.#hotwords.reset();
    this.#archiveCurrentThread();
    this.#updateStatus({
      threadId: null,
      activeTranscript: "",
      lastCommand: null,
      lastReply: null,
      lastError: null,
      phase: this.#status.connected ? "idle" : "offline",
    });
  }

  async #archiveWhenIdle(adapter: T3HostAdapter, threadId: string, gen: number): Promise<void> {
    const deadline = Date.now() + this.#turnTimeoutMs;
    let sawActive = false;
    while (!this.#disposed && this.#archiveGen === gen && Date.now() < deadline) {
      await new Promise((resolve) => setTimeout(resolve, this.#pollIntervalMs));
      if (this.#disposed || this.#archiveGen !== gen) return;
      try {
        const snapshot = await adapter.readThread(threadId);
        const status = snapshot.threadStatus;
        const isTerminal = status !== null && TERMINAL_THREAD_STATUSES.has(status);
        if (!isTerminal && status !== null) {
          sawActive = true;
          continue;
        }
        if (isTerminal && (sawActive || snapshot.messages.some((m) => m.role === "assistant"))) {
          break;
        }
      } catch {
        break;
      }
    }
    if (!this.#disposed && this.#archiveGen === gen) {
      void adapter.archiveThread(threadId).catch(() => undefined);
    }
  }

  async sendTextCommand(senderName: string, text: string): Promise<{ hostId: string; threadId: string }> {
    const trimmed = text.trim();
    if (trimmed.length === 0) {
      throw new Error("Empty message");
    }
    const adapter = this.#resolveAnyConnectedHost();
    if (!adapter) {
      throw new Error("No connected T3 Code host available for Вахтёр.");
    }
    const gen = ++this.#archiveGen;
    const formatted = `[${senderName}]: ${trimmed}`;
    let threadId = this.#status.hostId === adapter.id ? this.#status.threadId : null;
    if (threadId) {
      try {
        await adapter.unarchiveThread(threadId);
        await adapter.sendMessage(threadId, formatted, "steer");
      } catch {
        threadId = null;
      }
    }
    if (!threadId) {
      threadId = await adapter.launchThread({
        title: "Вахтёр — Discord Call",
        scratch: true,
        message: buildInitialPrompt(formatted, this.#status.channelName),
        runtimeMode: "full-access",
        interactionMode: "default",
      });
      this.#updateStatus({ hostId: adapter.id, threadId, lastCommand: trimmed, lastError: null });
    } else {
      this.#updateStatus({ lastCommand: trimmed, lastError: null });
    }
    void this.#archiveWhenIdle(adapter, threadId, gen);
    return { hostId: adapter.id, threadId };
  }

  dispose(): void {
    this.#disposed = true;
    this.detachChannel();
  }

  #hasOngoingVoiceActivity(): boolean {
    return (
      this.#activeSpeakerNames.size > 0 ||
      this.#bufferingSpeakers.size > 0 ||
      this.#processingQueue ||
      this.#utteranceQueue.length > 0
    );
  }

  setAudioBuffering(speakerId: string, _speakerName: string, buffering: boolean): void {
    if (!this.#status.connected) return;
    if (this.#allowedUserIds && !this.#allowedUserIds.has(speakerId)) return;
    if (buffering) {
      this.#bufferingSpeakers.add(speakerId);
      if (this.#hotwords.isListening) {
        this.#clearListenTimer();
      }
    } else {
      this.#bufferingSpeakers.delete(speakerId);
      if (
        this.#hotwords.isListening &&
        !this.#turnInFlight &&
        !this.#hasOngoingVoiceActivity()
      ) {
        this.#armListenTimer(this.#hotwords.activeTranscript.length > 0);
      }
    }
  }

  setSpeakerActive(speakerId: string, speakerName: string, active: boolean): void {
    if (!this.#status.connected) return;
    if (this.#allowedUserIds && !this.#allowedUserIds.has(speakerId)) return;
    if (active) {
      this.#activeSpeakerNames.set(speakerId, speakerName);
      if (this.#hotwords.isListening) {
        this.#clearListenTimer();
      }
    } else {
      this.#activeSpeakerNames.delete(speakerId);
      if (
        this.#hotwords.isListening &&
        !this.#turnInFlight &&
        !this.#hasOngoingVoiceActivity()
      ) {
        this.#armListenTimer(this.#hotwords.activeTranscript.length > 0);
      }
    }
    this.#updateStatus({
      activeSpeakers: Array.from(this.#activeSpeakerNames.values()),
    });
  }

  enqueueUtterance(utterance: SpeakerUtterance): void {
    if (this.#disposed || !this.#status.connected) return;
    if (this.#allowedUserIds && !this.#allowedUserIds.has(utterance.speakerId)) return;
    if (this.#turnInFlight) return;
    if (utterance.pcm16.byteLength < MIN_UTTERANCE_BYTES) return;
    const rms = computePcm16Rms(utterance.pcm16);
    if (rms < MIN_UTTERANCE_RMS) return;

    if (this.#hotwords.isListening) {
      this.#clearListenTimer();
    }

    this.#utteranceQueue.push(utterance);
    this.#utteranceQueue.sort((a, b) => a.startedAt - b.startedAt);
    while (this.#utteranceQueue.length > MAX_PENDING_UTTERANCES) {
      this.#utteranceQueue.shift();
    }
    void this.#drainQueue();
  }

  async #drainQueue(): Promise<void> {
    if (this.#processingQueue) return;
    this.#processingQueue = true;
    try {
      while (!this.#disposed && this.#status.connected && this.#utteranceQueue.length > 0) {
        if (this.#turnInFlight) break;
        const next = this.#utteranceQueue.shift()!;
        await this.#processUtterance(next);
      }
    } finally {
      this.#processingQueue = false;
      if (
        !this.#disposed &&
        this.#status.connected &&
        !this.#turnInFlight &&
        this.#hotwords.isListening &&
        !this.#hasOngoingVoiceActivity() &&
        !this.#listenTimer
      ) {
        this.#armListenTimer(this.#hotwords.activeTranscript.length > 0);
      }
    }
  }

  async #processUtterance(utterance: SpeakerUtterance): Promise<void> {
    const adapter = this.#resolveHost();
    if (!adapter) {
      this.#updateStatus({
        lastError: this.#allowCloudStt
          ? "No connected T3 Code host with STT available."
          : "No connected T3 Code host with local STT ready (Settings → Voice).",
      });
      return;
    }

    let text: string;
    try {
      text = await adapter.transcribePcm16(utterance.pcm16, {
        language: "ru",
        customWords: VAKHTER_CUSTOM_WORDS,
        preferLocalOnly: !this.#allowCloudStt,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      this.#updateStatus({ lastError: msg });
      return;
    }

    if (this.#disposed || !this.#status.connected || this.#turnInFlight) return;
    const trimmed = text.trim();
    if (trimmed.length === 0) {
      process.stdout.write(
        `[t3-office:vakhter] STT empty (${utterance.speakerName}, ${utterance.pcm16.byteLength}B)\n`,
      );
      return;
    }

    const transition = this.#hotwords.ingest({
      speakerId: utterance.speakerId,
      speakerName: utterance.speakerName,
      text: trimmed,
      timestamp: utterance.startedAt,
    });
    process.stdout.write(
      `[t3-office:vakhter] STT (${utterance.speakerName}): "${trimmed.slice(0, 120)}" -> ${transition.action}\n`,
    );

    if (transition.action === "ignore") return;

    if (transition.action === "wake") {
      if (!this.#hasOngoingVoiceActivity()) {
        this.#armListenTimer(transition.transcript.length > 0);
      } else {
        this.#clearListenTimer();
      }
      this.#updateStatus({
        phase: "listening",
        hostId: adapter.id,
        activeTranscript: transition.transcript,
        lastError: null,
      });
      void this.#playChimeSafe("wake");
      return;
    }

    if (transition.action === "append") {
      if (!this.#hasOngoingVoiceActivity()) {
        this.#armListenTimer(transition.transcript.length > 0);
      } else {
        this.#clearListenTimer();
      }
      this.#updateStatus({
        phase: "listening",
        hostId: adapter.id,
        activeTranscript: transition.transcript,
        lastError: null,
      });
      return;
    }

    if (transition.action === "cancel") {
      this.#clearListenTimer();
      this.#updateStatus({
        phase: "idle",
        activeTranscript: "",
      });
      void this.#playChimeSafe("cancel");
      return;
    }

    if (transition.action === "submit") {
      this.#clearListenTimer();
      await this.#executeCommand(adapter, transition.prompt, transition.displayCommand);
    }
  }

  async #executeCommand(
    adapter: T3HostAdapter,
    prompt: string,
    displayCommand: string,
  ): Promise<void> {
    this.#turnInFlight = true;
    this.#archiveGen += 1;
    this.#utteranceQueue.length = 0;
    this.#updateStatus({
      phase: "thinking",
      hostId: adapter.id,
      activeTranscript: "",
      lastCommand: displayCommand,
      lastError: null,
    });
    void this.#playChimeSafe("ack");

    let activeThreadId: string | null = null;
    try {
      const turnStartedAt = Date.now();
      let threadId = this.#status.hostId === adapter.id ? this.#status.threadId : null;
      const knownAssistantIds = new Set<string>();
      let previousMessageCount = 0;

      if (threadId) {
        try {
          const readFast = adapter.readThreadLatest
            ? () => adapter.readThreadLatest!(threadId!)
            : () => adapter.readThread(threadId!);
          const [snapshot] = await Promise.all([
            readFast(),
            adapter.unarchiveThread(threadId),
          ]);
          previousMessageCount = snapshot.messages.length;
          for (const msg of snapshot.messages) {
            if (msg.role === "assistant") {
              knownAssistantIds.add(msg.id);
            }
          }
          await adapter.sendMessage(threadId, prompt, "queue");
        } catch {
          threadId = null;
        }
      }

      if (!threadId) {
        threadId = await adapter.launchThread({
          title: "Вахтёр — Discord Call",
          scratch: true,
          message: buildInitialPrompt(prompt, this.#status.channelName),
          runtimeMode: "full-access",
          interactionMode: "default",
        });
        this.#updateStatus({ hostId: adapter.id, threadId });
      }
      activeThreadId = threadId;

      let speculativeText: string | null = null;
      let speculativePromise: Promise<{ mimeType: string; bytes: Uint8Array } | null> | null = null;

      const replyRaw = await this.#waitForAssistantReply(
        adapter,
        threadId,
        knownAssistantIds,
        previousMessageCount,
        (candidateRaw) => {
          const clean = cleanTextForSpeech(candidateRaw);
          if (clean.length === 0 || clean === speculativeText) return;
          speculativeText = clean;
          speculativePromise = this.#synthesizeSpeechWithFallback(adapter, clean).catch(() => null);
        },
      );
      const waitMs = Date.now() - turnStartedAt;

      void adapter.archiveThread(threadId).catch(() => undefined);
      activeThreadId = null;

      if (this.#disposed || !this.#status.connected) return;

      const spokenText = cleanTextForSpeech(replyRaw);
      if (spokenText.length === 0) {
        this.#updateStatus({
          phase: "idle",
          lastReply: replyRaw.trim() || null,
        });
        return;
      }

      this.#updateStatus({
        phase: "speaking",
        lastReply: spokenText,
      });

      try {
        const ttsStartedAt = Date.now();
        let synthesized: { mimeType: string; bytes: Uint8Array } | null = null;
        let prewarmed = false;
        if (speculativeText === spokenText && speculativePromise) {
          synthesized = await speculativePromise;
          prewarmed = synthesized !== null;
        }
        if (!synthesized) {
          synthesized = await this.#synthesizeSpeechWithFallback(adapter, spokenText);
        }
        const ttsMs = Date.now() - ttsStartedAt;
        if (!this.#disposed && this.#status.connected && this.#output) {
          const playStartedAt = Date.now();
          await this.#output.playEncodedAudio(synthesized.bytes, synthesized.mimeType);
          const playMs = Date.now() - playStartedAt;
          process.stdout.write(
            `[t3-office:vakhter] Turn timing: wait=${waitMs}ms tts=${ttsMs}ms${prewarmed ? " (prewarmed)" : ""} play=${playMs}ms\n`,
          );
        }
      } catch (ttsErr) {
        const msg = ttsErr instanceof Error ? ttsErr.message : String(ttsErr);
        process.stderr.write(`[t3-office:vakhter] TTS playback failed: ${msg}\n`);
        this.#updateStatus({ lastError: `TTS: ${msg}` });
        await this.#playChimeSafe("error");
      }

      if (!this.#disposed && this.#status.connected) {
        this.#updateStatus({ phase: "idle" });
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      process.stderr.write(`[t3-office:vakhter] Command execution failed: ${msg}\n`);
      this.#updateStatus({
        phase: this.#status.connected ? "error" : "offline",
        lastError: msg,
      });
      await this.#playChimeSafe("error");
      if (!this.#disposed && this.#status.connected) {
        setTimeout(() => {
          if (!this.#disposed && this.#status.connected && this.#status.phase === "error") {
            this.#updateStatus({ phase: "idle" });
          }
        }, 3_000);
      }
    } finally {
      if (activeThreadId) {
        void adapter.archiveThread(activeThreadId).catch(() => undefined);
      }
      this.#turnInFlight = false;
      if (!this.#disposed && this.#status.connected && this.#utteranceQueue.length > 0) {
        void this.#drainQueue();
      }
    }
  }

  async #synthesizeSpeechWithFallback(
    primaryAdapter: T3HostAdapter,
    text: string,
  ): Promise<{ mimeType: string; bytes: Uint8Array }> {
    const summaries = this.#hosts.getHostSummaries();
    const candidates: T3HostAdapter[] = [];
    const seen = new Set<string>();

    const addCandidate = (host: T3HostAdapter | null) => {
      if (!host || seen.has(host.id)) return;
      seen.add(host.id);
      candidates.push(host);
    };

    const primarySummary = summaries.find((s) => s.id === primaryAdapter.id);
    if (primarySummary?.ttsAvailable) {
      addCandidate(primaryAdapter);
    }
    for (const summary of summaries) {
      if (!summary.connected || !summary.enabled || !summary.ttsAvailable) continue;
      addCandidate(this.#hosts.getAdapter(summary.id));
    }
    addCandidate(primaryAdapter);

    let lastT3Error: string | null = null;
    for (const candidate of candidates) {
      try {
        const audio = await candidate.synthesizeSpeech(text);
        if (audio.bytes.byteLength > 0) {
          return audio;
        }
      } catch (err) {
        lastT3Error = err instanceof Error ? err.message : String(err);
      }
    }

    const fallback = await this.#fallbackSynthesizeSpeech(text);
    if (fallback && fallback.bytes.byteLength > 0) {
      if (lastT3Error) {
        process.stderr.write(
          `[t3-office:vakhter] T3 TTS unavailable (${lastT3Error}); speaking with local fallback TTS\n`,
        );
      }
      return fallback;
    }

    throw new Error(
      lastT3Error ??
        "Нет доступного TTS: установите локальную модель TTS или облачный ключ в T3 Code (Settings → Voice).",
    );
  }

  async #waitForAssistantReply(
    adapter: T3HostAdapter,
    threadId: string,
    knownAssistantIds: ReadonlySet<string>,
    previousMessageCount: number,
    onCompletedCandidate?: (text: string) => void,
  ): Promise<string> {
    const deadline = Date.now() + this.#turnTimeoutMs;
    let sawActive = false;
    let settledPollsWithoutNewMessage = 0;
    let consecutivePollErrors = 0;
    let lastNullStatusText: string | null = null;
    let stableNullStatusPolls = 0;

    while (!this.#disposed && this.#status.connected && Date.now() < deadline) {
      await new Promise((resolve) => setTimeout(resolve, this.#pollIntervalMs));
      if (this.#disposed || !this.#status.connected) {
        return "";
      }

      let snapshot: {
        readonly messages: readonly T3Message[];
        readonly threadStatus: T3ThreadStatus | null;
      };
      try {
        snapshot = adapter.readThreadLatest
          ? await adapter.readThreadLatest(threadId)
          : await adapter.readThread(threadId);
        consecutivePollErrors = 0;
      } catch (err) {
        consecutivePollErrors += 1;
        if (consecutivePollErrors >= MAX_TRANSIENT_POLL_ERRORS) {
          throw err;
        }
        continue;
      }

      const status = snapshot.threadStatus;
      const isTerminal = status !== null && TERMINAL_THREAD_STATUSES.has(status);
      if (!isTerminal && status !== null) {
        sawActive = true;
      }

      const newest = findLatestAssistantMessage(
        snapshot.messages,
        knownAssistantIds,
        previousMessageCount,
      );
      if (newest && isTerminal) {
        return newest.text;
      }
      if (newest && newest.status === "completed") {
        onCompletedCandidate?.(newest.text);
      }
      if (newest && status === null) {
        if (newest.text === lastNullStatusText) {
          stableNullStatusPolls += 1;
          if (stableNullStatusPolls >= STABLE_NULL_STATUS_POLLS) {
            return newest.text;
          }
        } else {
          lastNullStatusText = newest.text;
          stableNullStatusPolls = 1;
        }
      } else {
        lastNullStatusText = null;
        stableNullStatusPolls = 0;
      }
      if (isTerminal && sawActive) {
        settledPollsWithoutNewMessage += 1;
        if (settledPollsWithoutNewMessage >= 3) {
          return newest?.text ?? "";
        }
      }
    }

    if (this.#disposed || !this.#status.connected) {
      return "";
    }

    throw new Error("Вахтёр не дождался ответа от агента T3 (таймаут).");
  }

  #resolveHost(): T3HostAdapter | null {
    const summaries = this.#hosts.getHostSummaries();
    const isUsable = (summary: T3HostSummary): boolean => {
      if (!summary.connected || !summary.enabled) return false;
      if (this.#allowCloudStt) return summary.speechAvailable;
      return summary.localSpeechReady === true;
    };

    const preferredIds = [this.#preferredHostId, this.#status.hostId].filter(
      (id): id is string => id !== null && id.length > 0,
    );
    for (const id of preferredIds) {
      const summary = summaries.find((s) => s.id === id);
      if (summary && isUsable(summary)) {
        const adapter = this.#hosts.getAdapter(id);
        if (adapter) return adapter;
      }
    }

    const localReady = summaries.find(
      (s) => s.connected && s.enabled && s.localSpeechReady === true,
    );
    if (localReady) {
      const adapter = this.#hosts.getAdapter(localReady.id);
      if (adapter) return adapter;
    }

    if (this.#allowCloudStt) {
      const cloudReady = summaries.find((s) => s.connected && s.enabled && s.speechAvailable);
      if (cloudReady) {
        const adapter = this.#hosts.getAdapter(cloudReady.id);
        if (adapter) return adapter;
      }
    }

    return null;
  }

  #resolveAnyConnectedHost(): T3HostAdapter | null {
    const speechHost = this.#resolveHost();
    if (speechHost) return speechHost;
    const summaries = this.#hosts.getHostSummaries();
    const preferredIds = [this.#preferredHostId, this.#status.hostId].filter(
      (id): id is string => id !== null && id.length > 0,
    );
    for (const id of preferredIds) {
      const summary = summaries.find((s) => s.id === id);
      if (summary?.connected && summary.enabled) {
        const adapter = this.#hosts.getAdapter(id);
        if (adapter) return adapter;
      }
    }
    const anyReady = summaries.find((s) => s.connected && s.enabled);
    if (anyReady) {
      return this.#hosts.getAdapter(anyReady.id);
    }
    return null;
  }

  #armListenTimer(hasPayload: boolean): void {
    this.#clearListenTimer();
    if (this.#hasOngoingVoiceActivity()) {
      return;
    }
    const timeoutMs = hasPayload
      ? Math.min(this.#listenTimeoutMs, DEFAULT_PAYLOAD_SUBMIT_TIMEOUT_MS)
      : this.#listenTimeoutMs;
    this.#listenTimer = setTimeout(() => {
      this.#listenTimer = null;
      if (this.#disposed || !this.#status.connected || this.#turnInFlight) return;
      if (this.#hasOngoingVoiceActivity()) {
        return;
      }
      const flushed = this.#hotwords.forceSubmit();
      if (!flushed) {
        this.#updateStatus({ phase: "idle", activeTranscript: "" });
        void this.#playChimeSafe("cancel");
        return;
      }
      const adapter = this.#resolveHost();
      if (!adapter) {
        this.#updateStatus({ phase: "idle", activeTranscript: "" });
        void this.#playChimeSafe("error");
        return;
      }
      void this.#executeCommand(adapter, flushed.prompt, flushed.displayCommand);
    }, timeoutMs);
  }

  #clearListenTimer(): void {
    if (this.#listenTimer) {
      clearTimeout(this.#listenTimer);
      this.#listenTimer = null;
    }
  }

  async #playChimeSafe(kind: "wake" | "ack" | "cancel" | "error"): Promise<void> {
    if (!this.#output) return;
    try {
      await this.#output.playChime(kind);
    } catch {
      void 0;
    }
  }

  #updateStatus(patch: Partial<Omit<VakhterStatus, "updatedAt">> & { phase?: VakhterPhase }): void {
    this.#status = {
      ...this.#status,
      ...patch,
      updatedAt: Date.now(),
    };
    this.#onStatusChange?.(this.#status);
  }
}
