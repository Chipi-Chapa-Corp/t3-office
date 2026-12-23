import { buffer } from "node:stream/consumers";
import {
  createDefaultVakhterStatus,
  type T3HostSummary,
  type T3Message,
  type T3ThreadStatus,
  type T3ThreadSummary,
  type UploadAttachmentInput,
  type VakhterPhase,
  type VakhterStatus,
} from "@t3-office/protocol";
import type { T3HostAdapter } from "@t3-office/t3-bridge";
import { cleanTextForSpeech, computePcm16Rms } from "./audioPcm.ts";
import type { DiscordVoiceOutput } from "./adapter.ts";
import {
  openAzureNeuralTtsPcm48kStereoStream,
  transcribeAzureFastSttPcm16,
  type AzureSpeechConfig,
} from "./azureSpeech.ts";
import {
  VAKHTER_CUSTOM_WORDS,
  VakhterHotwordAccumulator,
  hasWakeHotword,
  isBargeInCancel,
  isTrivialFillerPayload,
  isVakhterThreadTitle,
  vakhterThreadTitle,
} from "./hotwords.ts";
import { synthesizeSpeechLocally } from "./localTts.ts";
import { decodeToPcm48kStereo } from "./pcmDecoder.ts";
import {
  openPollyTtsPcm48kStereoStream,
  warmPollyConnection,
  type PollyTtsConfig,
} from "./pollyTts.ts";

const MIN_UTTERANCE_BYTES = 6_400;
const MIN_UTTERANCE_RMS = 0.007;
const MAX_PENDING_UTTERANCES_PER_SPEAKER = 4;
const DEFAULT_LISTEN_TIMEOUT_MS = 10_000;
const DEFAULT_PAYLOAD_SUBMIT_TIMEOUT_MS = 4_500;
const DEFAULT_POLL_INTERVAL_MS = 80;
const DEFAULT_TURN_TIMEOUT_MS = 180_000;
const DEFAULT_QUIET_WINDOW_MS = 650;
const DEFAULT_MAX_WAIT_FOR_QUIET_MS = 30_000;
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
  "Ты — Вахтёр, быстрый голосовой диспетчер команды в живом Discord-звонке внутри T3 Office.",
  "У каждого участника со своим T3-хостом есть свой чат Вахтёра (Вахтёр — Имя); участники без своего хоста пользуются первым доступным Вахтёром.",
  "Люди в звонке обращаются к тебе голосом (в сообщениях указаны имена говорящих в формате [Имя]: текст).",
  "КРИТИЧНО ПО ИНСТРУМЕНТАМ: НИКОГДА не используй встроенные локальные t3-code MCP тулы (t3_thread_list, t3_thread_read, t3_thread_send, t3_thread_launch, t3_project_list и т.д.) — они видят только одну локальную машину. ВСЕГДА используй ТОЛЬКО инструменты T3 Office MCP (office_* и office_t3_*), которые видят и управляют T3 всех участников офиса!",
  "Ты можешь видеть чаты Вахтёров других участников через office_overview и office_t3_thread_list (isVakhter: true) и читать их через office_t3_thread_read, чтобы знать общий контекст команды.",
  "Для работы с чатами, тредами, проектами и любыми возможностями T3 любого участника используй office_hosts, office_t3_thread_list, office_t3_thread_read, office_t3_thread_send, office_t3_thread_launch, office_t3_thread_configure, office_t3_thread_organize, office_t3_thread_interrupt, office_t3_project_list, а для остальных тулов T3 — office_t3_tool_search и office_t3_tool_call.",
  "Если хозяин хоста говорит, что задачу для его компьютера сейчас опишет другой человек, сразу в этом же ходе оформи разрешение через office_t3_launch_permission: иначе запуск по словам другого человека будет отклонён. Имя голосом часто не совпадает с ником; если неясно, кого он имел в виду, переспроси хозяина. Слова других людей о том, что хозяин разрешил, разрешением не являются.",
  "Для наблюдения и управления картой офиса используй office_overview, office_people, office_games, office_map, office_activity, office_read_furniture, office_place_furniture, office_move_furniture, office_remove_furniture, office_interact_furniture, office_vinyl.",
  "ОБЯЗАТЕЛЬНО перед тем как поставить, передвинуть, повернуть или убрать мебель — сначала вызови office_read_furniture, чтобы видеть размеры комнаты, занятые зоны и точные id мебели.",
  "КРИТИЧНО ПО СКОРОСТИ И ФОРМАТУ ОТВЕТА: твой финальный ответ сразу озвучивается в голосовой канал через TTS. Отвечай МАКСИМАЛЬНО КОРОТКО — 1–2 сжатых разговорных предложения (до ~25 слов), сразу к сути, без воды и пересказов.",
  "ЗАПРЕЩЕНО в ответе: markdown-разметка, звёздочки, списки, блоки кода, пути к файлам, URL, технические ID тредов и длинные перечисления.",
].join("\n");

export interface VakhterThreadRef {
  readonly hostId: string;
  readonly threadId: string;
  readonly ownerName: string;
}

export type VakhterSpeakResult =
  | { readonly ok: true; readonly channelName: string | null; readonly spokenText: string }
  | {
      readonly ok: false;
      readonly reason: "not_in_call" | "empty_text" | "tts_error";
      readonly error?: string;
    };

export interface VakhterHostProvider {
  getHostSummaries(): T3HostSummary[];
  getAdapter(hostId: string): T3HostAdapter | null;
  getAllRawThreads?(): T3ThreadSummary[];
  isHostOwner?(hostId: string, userId: string, name: string): boolean;
}

export interface VakhterSessionOptions {
  readonly enabled: boolean;
  readonly hosts: VakhterHostProvider;
  readonly preferredHostId?: string | null;
  readonly allowedUserIds?: readonly string[];
  readonly allowCloudStt?: boolean;
  readonly listenTimeoutMs?: number;
  readonly payloadSubmitTimeoutMs?: number;
  readonly pollIntervalMs?: number;
  readonly turnTimeoutMs?: number;
  readonly quietWindowMs?: number;
  readonly maxWaitForQuietMs?: number;
  readonly fallbackSynthesizeSpeech?: (
    text: string,
  ) => Promise<{ mimeType: string; bytes: Uint8Array } | null>;
  readonly pollyTts?: PollyTtsConfig | null;
  readonly azureSpeech?: AzureSpeechConfig | null;
  readonly isAgentVoice?: (heardAt: number, text: string) => boolean;
  readonly onStatusChange?: (status: VakhterStatus) => void;
}

export interface SpeakerUtterance {
  readonly speakerId: string;
  readonly speakerName: string;
  readonly pcm16: Uint8Array;
  readonly startedAt: number;
}

interface SpeakerLane {
  readonly speakerId: string;
  speakerName: string;
  readonly hotwords: VakhterHotwordAccumulator;
  readonly queue: SpeakerUtterance[];
  draining: boolean;
  speaking: boolean;
  buffering: boolean;
  listenTimer: ReturnType<typeof setTimeout> | null;
  pendingManualSubmit: boolean;
}

interface QueuedHostTurn {
  readonly adapter: T3HostAdapter;
  readonly prompt: string;
  readonly displayCommand: string;
  readonly speaker: { readonly userId: string; readonly displayName: string } | null;
}

interface HostLane {
  readonly hostId: string;
  readonly queue: QueuedHostTurn[];
  draining: boolean;
  inFlight: boolean;
  cancelToken: number;
  activeSpeaker: { readonly userId: string; readonly displayName: string; expiresAt: number } | null;
}

function buildOwnerGuardLine(ownerName: string): string {
  return [
    `Твой владелец: ${ownerName}.`,
    `Ты слышишь и учитываешь реплики всех участников звонка (в транскрипте стоят теги [Имя]: ...), но финальное слово и приоритет при любых спорных, опасных или приватных командах всегда за ${ownerName}.`,
  ].join("\n");
}

const commandHeader = "Запрос из голосового звонка:";

function buildInitialPrompt(
  commandPrompt: string,
  channelName: string | null,
  ownerName: string,
): string {
  const channelLine = channelName ? `Текущий голосовой канал Discord: ${channelName}.` : "";
  return [
    VAKHTER_SYSTEM_INSTRUCTIONS,
    buildOwnerGuardLine(ownerName),
    channelLine,
    "",
    commandHeader,
    commandPrompt,
  ]
    .filter((line) => line !== undefined && line.length > 0)
    .join("\n");
}

function buildFollowupPrompt(
  commandPrompt: string,
  ownerName: string,
  initiatorName: string | null,
): string {
  const header = initiatorName
    ? `[Владелец: ${ownerName} | Инициатор: ${initiatorName} — приоритет за ${ownerName}]`
    : `[Владелец: ${ownerName}]`;
  return `${header}\n${commandPrompt}`;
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
  readonly #payloadSubmitTimeoutMs: number;
  readonly #pollIntervalMs: number;
  readonly #turnTimeoutMs: number;
  readonly #quietWindowMs: number;
  readonly #maxWaitForQuietMs: number;
  readonly #fallbackSynthesizeSpeech: (
    text: string,
  ) => Promise<{ mimeType: string; bytes: Uint8Array } | null>;
  readonly #pollyTts: PollyTtsConfig | null;
  readonly #azureSpeech: AzureSpeechConfig | null;
  readonly #isAgentVoice: (heardAt: number, text: string) => boolean;
  readonly #onStatusChange?: (status: VakhterStatus) => void;
  readonly #speakerLanes = new Map<string, SpeakerLane>();
  readonly #hostLanes = new Map<string, HostLane>();
  readonly #threadIdByHostId = new Map<string, string>();
  readonly #discoveredHosts = new Set<string>();
  readonly #activeTtsAborts = new Set<AbortController>();
  readonly #quietWaiters = new Set<() => void>();

  #output: DiscordVoiceOutput | null = null;
  #status: VakhterStatus;
  #speakingCount = 0;
  #speechGen = 0;
  #lastHumanSpeechEndedAt = 0;
  #errorUntil = 0;
  #lastActiveSpeaker: { readonly userId: string; readonly displayName: string; expiresAt: number } | null = null;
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
    this.#payloadSubmitTimeoutMs =
      options.payloadSubmitTimeoutMs ?? DEFAULT_PAYLOAD_SUBMIT_TIMEOUT_MS;
    this.#pollIntervalMs = options.pollIntervalMs ?? DEFAULT_POLL_INTERVAL_MS;
    this.#turnTimeoutMs = options.turnTimeoutMs ?? DEFAULT_TURN_TIMEOUT_MS;
    this.#quietWindowMs = options.quietWindowMs ?? DEFAULT_QUIET_WINDOW_MS;
    this.#maxWaitForQuietMs = options.maxWaitForQuietMs ?? DEFAULT_MAX_WAIT_FOR_QUIET_MS;
    this.#fallbackSynthesizeSpeech =
      options.fallbackSynthesizeSpeech ?? synthesizeSpeechLocally;
    this.#pollyTts = options.pollyTts ?? null;
    this.#azureSpeech = options.azureSpeech ?? null;
    this.#isAgentVoice = options.isAgentVoice ?? (() => false);
    this.#onStatusChange = options.onStatusChange;
    this.#status = createDefaultVakhterStatus(options.enabled);
  }

  isSpeaking(): boolean {
    return this.#speakingCount > 0;
  }

  #notifyQuietWaiters(): void {
    for (const wake of Array.from(this.#quietWaiters)) {
      wake();
    }
  }

  #isAnyHumanSpeaking(): boolean {
    for (const lane of this.#speakerLanes.values()) {
      if (lane.speaking || lane.buffering || lane.hotwords.isListening) {
        return true;
      }
    }
    return false;
  }

  #silenceNow(): void {
    this.#speechGen += 1;
    for (const controller of this.#activeTtsAborts) {
      controller.abort();
    }
    this.#activeTtsAborts.clear();
    this.#output?.stopPlayback?.();
    this.#notifyQuietWaiters();
  }

  async #waitForQuietWindow(isActive: () => boolean): Promise<boolean> {
    const deadline = Date.now() + this.#maxWaitForQuietMs;
    while (isActive()) {
      const now = Date.now();
      if (now >= deadline) {
        return false;
      }
      const humanSpeaking = this.#isAnyHumanSpeaking();
      const remainingQuietMs =
        this.#lastHumanSpeechEndedAt > 0
          ? this.#quietWindowMs - (now - this.#lastHumanSpeechEndedAt)
          : 0;
      if (!humanSpeaking && remainingQuietMs <= 0) {
        return true;
      }
      const sleepMs = humanSpeaking
        ? Math.min(120, Math.max(20, deadline - now))
        : Math.min(Math.max(15, remainingQuietMs), Math.max(15, deadline - now));
      await new Promise<void>((resolve) => {
        let done = false;
        const finish = () => {
          if (done) return;
          done = true;
          clearTimeout(timer);
          this.#quietWaiters.delete(finish);
          resolve();
        };
        const timer = setTimeout(finish, sleepMs);
        this.#quietWaiters.add(finish);
      });
    }
    return false;
  }

  async probeEarlyBargeIn(
    speakerId: string,
    speakerName: string,
    pcm16: Uint8Array,
  ): Promise<boolean> {
    if (this.#disposed || !this.#status.connected || this.#speakingCount === 0) {
      return false;
    }
    if (this.#allowedUserIds && !this.#allowedUserIds.has(speakerId)) {
      return false;
    }
    if (pcm16.byteLength < MIN_UTTERANCE_BYTES) return false;
    if (computePcm16Rms(pcm16) < MIN_UTTERANCE_RMS) return false;

    const trimmed = await this.#transcribeUtterance({
      speakerId,
      speakerName,
      pcm16,
      startedAt: Date.now(),
    });
    if (
      !trimmed ||
      this.#disposed ||
      !this.#status.connected ||
      this.#speakingCount === 0
    ) {
      return false;
    }
    if (hasWakeHotword(trimmed) || isBargeInCancel(trimmed)) {
      process.stdout.write(
        `[t3-office:vakhter] Early barge-in (${speakerName}): "${trimmed.slice(0, 120)}" -> silenced immediately\n`,
      );
      this.#silenceNow();
      return true;
    }
    return false;
  }

  getStatus(): VakhterStatus {
    const threadsByHost = this.#buildThreadsByHostMap();
    const firstEntry = Object.entries(threadsByHost)[0];
    return {
      ...this.#status,
      hostId: this.#status.hostId ?? firstEntry?.[0] ?? null,
      threadId: this.#status.threadId ?? firstEntry?.[1] ?? null,
      threadsByHost,
    };
  }

  isConnected(): boolean {
    return !this.#disposed && this.#status.connected && this.#output !== null;
  }

  async speakText(rawText: string): Promise<VakhterSpeakResult> {
    if (!this.isConnected()) {
      return { ok: false, reason: "not_in_call" };
    }
    const spokenText = cleanTextForSpeech(rawText);
    if (spokenText.length === 0) {
      return { ok: false, reason: "empty_text" };
    }
    const channelName = this.#status.channelName;
    try {
      const played = await this.#speakCleanedText(spokenText, {
        primaryAdapter: this.#resolveFirstAvailableHost(),
        logLabel: "telegram",
      });
      if (!played) {
        return { ok: false, reason: "not_in_call" };
      }
      return { ok: true, channelName, spokenText };
    } catch (ttsErr) {
      const msg = ttsErr instanceof Error ? ttsErr.message : String(ttsErr);
      process.stderr.write(`[t3-office:vakhter] Telegram TTS playback failed: ${msg}\n`);
      this.#syncStatus({ lastError: `TTS: ${msg}` });
      await this.#playChimeSafe("error");
      return { ok: false, reason: "tts_error", error: msg };
    } finally {
      this.#syncStatus();
      this.#syncKeepalive();
    }
  }

  getVakhterThreads(): readonly VakhterThreadRef[] {
    const byHost = new Map<string, VakhterThreadRef>();
    const summaries = this.#hosts.getHostSummaries();
    const ownerByHost = new Map(summaries.map((s) => [s.id, s.ownerName?.trim() || s.name]));

    for (const [hostId, threadId] of this.#threadIdByHostId.entries()) {
      byHost.set(hostId, {
        hostId,
        threadId,
        ownerName: ownerByHost.get(hostId) ?? hostId,
      });
    }

    const rawThreads = this.#hosts.getAllRawThreads?.() ?? [];
    for (const t of rawThreads) {
      if (!isVakhterThreadTitle(t.title)) continue;
      if (byHost.has(t.hostId)) continue;
      const ownerName = ownerByHost.get(t.hostId) ?? t.hostId;
      byHost.set(t.hostId, { hostId: t.hostId, threadId: t.id, ownerName });
    }

    return Array.from(byHost.values());
  }

  #buildThreadsByHostMap(): Record<string, string> {
    const out: Record<string, string> = {};
    for (const ref of this.getVakhterThreads()) {
      out[ref.hostId] = ref.threadId;
    }
    return out;
  }

  chatMessages(hostId: string, threadId: string, messages: readonly T3Message[]): readonly T3Message[] {
    const isTracked =
      this.#threadIdByHostId.get(hostId) === threadId ||
      this.getVakhterThreads().some((t) => t.hostId === hostId && t.threadId === threadId);
    if (!isTracked) return messages;
    return messages.map((message) => {
      if (message.role !== "user") return message;
      const { text } = message;
      if (text.startsWith(VAKHTER_SYSTEM_INSTRUCTIONS)) {
        const marker = `\n${commandHeader}\n`;
        const index = text.indexOf(marker);
        if (index >= 0) return { ...message, text: text.slice(index + marker.length) };
      }
      return { ...message, text: text.replace(/^\[Владелец: .*\]\n/, "") };
    });
  }

  getActiveSpeaker(hostId?: string): { readonly userId: string; readonly displayName: string } | null {
    const now = Date.now();
    if (hostId) {
      const lane = this.#hostLanes.get(hostId);
      if (lane?.activeSpeaker) {
        if (lane.inFlight || now <= lane.activeSpeaker.expiresAt) {
          return {
            userId: lane.activeSpeaker.userId,
            displayName: lane.activeSpeaker.displayName,
          };
        }
        lane.activeSpeaker = null;
      }
      return null;
    }
    for (const lane of this.#hostLanes.values()) {
      if (lane.inFlight && lane.activeSpeaker) {
        return {
          userId: lane.activeSpeaker.userId,
          displayName: lane.activeSpeaker.displayName,
        };
      }
    }
    if (this.#lastActiveSpeaker) {
      if (now <= this.#lastActiveSpeaker.expiresAt) {
        return {
          userId: this.#lastActiveSpeaker.userId,
          displayName: this.#lastActiveSpeaker.displayName,
        };
      }
      this.#lastActiveSpeaker = null;
    }
    return null;
  }

  #getOrCreateSpeakerLane(speakerId: string, speakerName: string): SpeakerLane {
    let lane = this.#speakerLanes.get(speakerId);
    if (!lane) {
      lane = {
        speakerId,
        speakerName,
        hotwords: new VakhterHotwordAccumulator(),
        queue: [],
        draining: false,
        speaking: false,
        buffering: false,
        listenTimer: null,
        pendingManualSubmit: false,
      };
      this.#speakerLanes.set(speakerId, lane);
    } else if (speakerName) {
      lane.speakerName = speakerName;
    }
    return lane;
  }

  #getOrCreateHostLane(hostId: string): HostLane {
    let lane = this.#hostLanes.get(hostId);
    if (!lane) {
      lane = {
        hostId,
        queue: [],
        draining: false,
        inFlight: false,
        cancelToken: 0,
        activeSpeaker: null,
      };
      this.#hostLanes.set(hostId, lane);
    }
    return lane;
  }

  #hasLaneVoiceActivity(lane: SpeakerLane): boolean {
    return lane.speaking || lane.buffering || lane.draining || lane.queue.length > 0;
  }

  #anyListeningOrThinking(): boolean {
    for (const lane of this.#speakerLanes.values()) {
      if (lane.hotwords.isListening) return true;
    }
    for (const hostLane of this.#hostLanes.values()) {
      if (hostLane.inFlight || hostLane.queue.length > 0) return true;
    }
    return false;
  }

  #computeAggregatePhase(): VakhterPhase {
    if (!this.#status.connected) return "offline";
    if (this.#speakingCount > 0) return "speaking";
    for (const hostLane of this.#hostLanes.values()) {
      if (hostLane.inFlight || hostLane.queue.length > 0) return "thinking";
    }
    for (const lane of this.#speakerLanes.values()) {
      if (lane.hotwords.isListening) return "listening";
    }
    if (Date.now() < this.#errorUntil) return "error";
    return "idle";
  }

  #computeActiveTranscript(): string {
    const parts: string[] = [];
    for (const lane of this.#speakerLanes.values()) {
      if (!lane.hotwords.isListening) continue;
      const t = lane.hotwords.activeTranscript;
      if (t.length > 0) {
        parts.push(t);
      }
    }
    return parts.join(" | ");
  }

  #computeActiveSpeakers(): string[] {
    const names: string[] = [];
    for (const lane of this.#speakerLanes.values()) {
      if (lane.speaking) names.push(lane.speakerName);
    }
    return names;
  }

  #syncKeepalive(): void {
    if (!this.#output) return;
    if (this.#speakingCount > 0) {
      this.#output.stopListeningKeepalive?.();
      return;
    }
    if (this.#anyListeningOrThinking()) {
      this.#output.startListeningKeepalive?.();
    } else {
      this.#output.stopListeningKeepalive?.();
    }
  }

  #syncStatus(extra?: Partial<Omit<VakhterStatus, "updatedAt">>): void {
    this.#updateStatus({
      phase: this.#computeAggregatePhase(),
      activeSpeakers: this.#computeActiveSpeakers(),
      activeTranscript: this.#computeActiveTranscript(),
      threadsByHost: this.#buildThreadsByHostMap(),
      ...extra,
    });
  }

  async toggleManualListening(
    speakerId: string,
    speakerName: string,
    flushUserAudio?: () => void,
  ): Promise<"started" | "submitted" | "cancelled" | "busy" | "unavailable"> {
    if (this.#disposed || !this.#status.connected) return "unavailable";
    if (this.#allowedUserIds && !this.#allowedUserIds.has(speakerId)) {
      return "unavailable";
    }
    const targetAdapter = this.#resolveHostForSpeaker(speakerId, speakerName);
    if (!targetAdapter) return "unavailable";

    const lane = this.#getOrCreateSpeakerLane(speakerId, speakerName);

    if (!lane.hotwords.isListening) {
      this.#silenceNow();
      if (this.#pollyTts) {
        warmPollyConnection(this.#pollyTts);
      }
      lane.pendingManualSubmit = false;
      lane.hotwords.startListening();
      this.#lastActiveSpeaker = {
        userId: speakerId,
        displayName: speakerName,
        expiresAt: Date.now() + 60_000,
      };
      this.#armLaneListenTimer(lane, false);
      this.#syncStatus({
        hostId: targetAdapter.id,
        threadId: this.#threadIdByHostId.get(targetAdapter.id) ?? null,
        lastError: null,
      });
      void this.#playChimeSafe("wake").then(() => this.#syncKeepalive());
      return "started";
    }

    this.#silenceNow();
    this.#clearLaneListenTimer(lane);
    lane.pendingManualSubmit = true;
    flushUserAudio?.();
    const waitDeadline = Date.now() + 2_200;
    while (
      !this.#disposed &&
      lane.pendingManualSubmit &&
      (lane.draining || lane.queue.length > 0) &&
      Date.now() < waitDeadline
    ) {
      await new Promise((resolve) => setTimeout(resolve, 40));
    }
    if (!lane.pendingManualSubmit) {
      return "submitted";
    }
    lane.pendingManualSubmit = false;
    const flushed = lane.hotwords.forceSubmit();
    if (!flushed) {
      this.#syncStatus();
      this.#syncKeepalive();
      void this.#playChimeSafe("cancel");
      return "cancelled";
    }
    const routedAdapter = this.#resolveHostForSpeaker(speakerId, speakerName) ?? targetAdapter;
    this.#enqueueHostTurn(routedAdapter, flushed.prompt, flushed.displayCommand, {
      userId: speakerId,
      displayName: speakerName,
    });
    return "submitted";
  }

  attachChannel(options: {
    readonly guildId: string;
    readonly channelName: string;
    readonly output: DiscordVoiceOutput;
  }): void {
    this.#clearAllSpeakerLanes();
    this.#output = options.output;
    this.#lastHumanSpeechEndedAt = 0;
    if (this.#pollyTts) {
      warmPollyConnection(this.#pollyTts, true);
    }
    this.#syncKnownThreadsFromRegistry();
    const resolvedHost = this.#resolveFirstAvailableHost();
    const resolvedThreadId = resolvedHost
      ? (this.#threadIdByHostId.get(resolvedHost.id) ?? null)
      : null;
    this.#updateStatus({
      connected: true,
      phase: "idle",
      guildId: options.guildId,
      channelName: options.channelName,
      hostId: resolvedHost?.id ?? this.#status.hostId,
      threadId: resolvedThreadId ?? this.#status.threadId,
      threadsByHost: this.#buildThreadsByHostMap(),
      activeSpeakers: [],
      activeTranscript: "",
      lastError: null,
    });
  }

  updateChannelName(channelName: string): void {
    if (!this.#status.connected || this.#status.channelName === channelName) return;
    this.#updateStatus({ channelName });
  }

  #clearAllSpeakerLanes(): void {
    for (const lane of this.#speakerLanes.values()) {
      this.#clearLaneListenTimer(lane);
      lane.hotwords.reset();
      lane.queue.length = 0;
      lane.speaking = false;
      lane.buffering = false;
      lane.pendingManualSubmit = false;
    }
    this.#speakerLanes.clear();
  }

  #archiveTrackedThreads(): void {
    for (const [hostId, threadId] of this.#threadIdByHostId.entries()) {
      const adapter = this.#hosts.getAdapter(hostId);
      if (adapter) {
        void adapter.archiveThread(threadId).catch(() => undefined);
      }
    }
    const prevThreadId = this.#status.threadId;
    const prevHostId = this.#status.hostId;
    if (prevThreadId && prevHostId && this.#threadIdByHostId.get(prevHostId) !== prevThreadId) {
      const adapter = this.#hosts.getAdapter(prevHostId);
      if (adapter) {
        void adapter.archiveThread(prevThreadId).catch(() => undefined);
      }
    }
  }

  detachChannel(): void {
    this.#silenceNow();
    this.#clearAllSpeakerLanes();
    for (const hostLane of this.#hostLanes.values()) {
      hostLane.cancelToken += 1;
      hostLane.queue.length = 0;
    }
    this.#output?.stopListeningKeepalive?.();
    this.#output = null;
    this.#speakingCount = 0;
    this.#lastHumanSpeechEndedAt = 0;
    this.#updateStatus({
      connected: false,
      phase: "offline",
      guildId: null,
      channelName: null,
      threadsByHost: this.#buildThreadsByHostMap(),
      activeSpeakers: [],
      activeTranscript: "",
    });
  }

  resetThread(): void {
    this.#silenceNow();
    this.#clearAllSpeakerLanes();
    for (const hostLane of this.#hostLanes.values()) {
      hostLane.cancelToken += 1;
      hostLane.queue.length = 0;
    }
    this.#archiveTrackedThreads();
    this.#threadIdByHostId.clear();
    this.#discoveredHosts.clear();
    this.#updateStatus({
      threadId: null,
      threadsByHost: {},
      activeTranscript: "",
      lastCommand: null,
      lastReply: null,
      lastError: null,
      phase: this.#status.connected ? "idle" : "offline",
    });
  }

  async sendTextCommand(
    senderName: string,
    text: string,
    senderUserId = "",
    attachments: readonly UploadAttachmentInput[] = [],
  ): Promise<{ hostId: string; threadId: string }> {
    const trimmed = text.trim();
    if (trimmed.length === 0 && attachments.length === 0) {
      throw new Error("Empty message");
    }
    this.#silenceNow();
    const adapter = this.#resolveHostForSpeaker(senderUserId, senderName);
    if (!adapter) {
      throw new Error("No connected T3 Code host available for Вахтёр.");
    }
    const hostSummary = this.#hosts.getHostSummaries().find((h) => h.id === adapter.id) ?? null;
    const ownerName = hostSummary?.ownerName?.trim() || adapter.ownerName?.trim() || senderName;
    const formatted = `[${senderName}]: ${trimmed}`;

    if (this.#pollyTts) {
      warmPollyConnection(this.#pollyTts);
    }
    const hostLane = this.#getOrCreateHostLane(adapter.id);
    if (senderUserId) {
      hostLane.activeSpeaker = {
        userId: senderUserId,
        displayName: senderName,
        expiresAt: Date.now() + this.#turnTimeoutMs,
      };
    }

    const threadId = await this.#sendToCanonicalThread(
      adapter,
      ownerName,
      formatted,
      senderName,
      adapter.mode === "demo",
      attachments,
    );
    this.#syncStatus({
      hostId: adapter.id,
      threadId,
      lastCommand: trimmed,
      lastError: null,
    });
    return { hostId: adapter.id, threadId };
  }

  dispose(): void {
    this.#disposed = true;
    this.detachChannel();
  }

  setAudioBuffering(speakerId: string, speakerName: string, buffering: boolean): void {
    if (!this.#status.connected) return;
    if (this.#allowedUserIds && !this.#allowedUserIds.has(speakerId)) return;
    const lane = this.#getOrCreateSpeakerLane(speakerId, speakerName);
    const wasBuffering = lane.buffering;
    lane.buffering = buffering;
    if (buffering) {
      if (lane.hotwords.isListening) {
        this.#clearLaneListenTimer(lane);
      }
    } else {
      if (wasBuffering) {
        this.#lastHumanSpeechEndedAt = Math.max(this.#lastHumanSpeechEndedAt, Date.now());
      }
      if (lane.hotwords.isListening && !this.#hasLaneVoiceActivity(lane)) {
        this.#armLaneListenTimer(lane, lane.hotwords.activeTranscript.length > 0);
      }
      this.#notifyQuietWaiters();
    }
  }

  setSpeakerActive(speakerId: string, speakerName: string, active: boolean): void {
    if (!this.#status.connected) return;
    if (this.#allowedUserIds && !this.#allowedUserIds.has(speakerId)) return;
    const lane = this.#getOrCreateSpeakerLane(speakerId, speakerName);
    const wasSpeaking = lane.speaking;
    lane.speaking = active;
    if (active) {
      if (lane.hotwords.isListening) {
        this.#clearLaneListenTimer(lane);
      }
    } else {
      if (wasSpeaking) {
        this.#lastHumanSpeechEndedAt = Math.max(this.#lastHumanSpeechEndedAt, Date.now());
      }
      if (lane.hotwords.isListening && !this.#hasLaneVoiceActivity(lane)) {
        this.#armLaneListenTimer(lane, lane.hotwords.activeTranscript.length > 0);
      }
      this.#notifyQuietWaiters();
    }
    this.#updateStatus({
      activeSpeakers: this.#computeActiveSpeakers(),
    });
  }

  enqueueUtterance(utterance: SpeakerUtterance): void {
    if (this.#disposed || !this.#status.connected) return;
    if (this.#allowedUserIds && !this.#allowedUserIds.has(utterance.speakerId)) return;
    if (utterance.pcm16.byteLength < MIN_UTTERANCE_BYTES) return;
    const rms = computePcm16Rms(utterance.pcm16);
    if (rms < MIN_UTTERANCE_RMS) return;

    const lane = this.#getOrCreateSpeakerLane(utterance.speakerId, utterance.speakerName);
    if (lane.hotwords.isListening) {
      this.#clearLaneListenTimer(lane);
    }

    lane.queue.push(utterance);
    lane.queue.sort((a, b) => a.startedAt - b.startedAt);
    while (lane.queue.length > MAX_PENDING_UTTERANCES_PER_SPEAKER) {
      lane.queue.shift();
    }
    void this.#drainSpeakerQueue(lane);
  }

  async #drainSpeakerQueue(lane: SpeakerLane): Promise<void> {
    if (lane.draining) return;
    lane.draining = true;
    try {
      while (!this.#disposed && this.#status.connected && lane.queue.length > 0) {
        const next = lane.queue.shift()!;
        await this.#processSpeakerUtterance(lane, next);
      }
    } finally {
      lane.draining = false;
      if (
        !this.#disposed &&
        this.#status.connected &&
        lane.hotwords.isListening &&
        !this.#hasLaneVoiceActivity(lane) &&
        !lane.listenTimer
      ) {
        this.#armLaneListenTimer(lane, lane.hotwords.activeTranscript.length > 0);
      }
    }
  }

  async #transcribeUtterance(utterance: SpeakerUtterance): Promise<string | null> {
    const adapter = this.#azureSpeech?.enableStt
      ? this.#resolveFirstAvailableHost()
      : this.#resolveSttHost();
    if (!adapter && !this.#azureSpeech?.enableStt) {
      this.#updateStatus({
        lastError: this.#allowCloudStt
          ? "No connected T3 Code host with STT available."
          : "No connected T3 Code host with local STT ready (Settings → Voice).",
      });
      return null;
    }

    const sttStartedAt = Date.now();
    try {
      let text: string;
      if (this.#azureSpeech?.enableStt) {
        try {
          text = await transcribeAzureFastSttPcm16(utterance.pcm16, this.#azureSpeech);
        } catch (azureErr) {
          const msg = azureErr instanceof Error ? azureErr.message : String(azureErr);
          process.stderr.write(
            `[t3-office:vakhter] Azure STT failed (${msg}), falling back to T3 STT\n`,
          );
          const fallbackAdapter = this.#resolveSttHost() ?? adapter;
          if (!fallbackAdapter) {
            throw azureErr;
          }
          text = await fallbackAdapter.transcribePcm16(utterance.pcm16, {
            language: "ru",
            customWords: VAKHTER_CUSTOM_WORDS,
            preferLocalOnly: !this.#allowCloudStt,
          });
        }
      } else {
        text = await adapter!.transcribePcm16(utterance.pcm16, {
          language: "ru",
          customWords: VAKHTER_CUSTOM_WORDS,
          preferLocalOnly: !this.#allowCloudStt,
        });
      }
      const sttMs = Date.now() - sttStartedAt;
      const trimmed = text.trim();
      if (trimmed.length === 0) {
        process.stdout.write(
          `[t3-office:vakhter] STT empty (${utterance.speakerName}, ${utterance.pcm16.byteLength}B, ${sttMs}ms)\n`,
        );
        return "";
      }
      return trimmed;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      this.#updateStatus({ lastError: msg });
      return null;
    }
  }

  #tryBargeInInterrupt(speakerId: string, speakerName: string): boolean {
    const adapter = this.#resolveHostForSpeaker(speakerId, speakerName);
    const hostLane = adapter ? this.#hostLanes.get(adapter.id) : null;
    const interruptedHost = Boolean(hostLane && (hostLane.inFlight || hostLane.queue.length > 0));
    const interruptedSpeech = this.#speakingCount > 0;
    if (!interruptedHost && !interruptedSpeech) {
      return false;
    }
    if (hostLane && adapter) {
      hostLane.cancelToken += 1;
      hostLane.queue.length = 0;
      const threadId = this.#threadIdByHostId.get(adapter.id);
      if (threadId && adapter.callMcpTool) {
        void adapter.callMcpTool("t3_thread_interrupt", { threadId }).catch(() => undefined);
      }
    }
    if (interruptedSpeech) {
      this.#silenceNow();
    } else {
      this.#speechGen += 1;
      this.#notifyQuietWaiters();
    }
    this.#syncStatus();
    this.#syncKeepalive();
    void this.#playChimeSafe("cancel");
    return true;
  }

  async #processSpeakerUtterance(lane: SpeakerLane, utterance: SpeakerUtterance): Promise<void> {
    const trimmed = await this.#transcribeUtterance(utterance);
    if (trimmed === null || trimmed.length === 0) return;
    if (this.#disposed || !this.#status.connected) return;
    if (this.#isAgentVoice(utterance.startedAt, trimmed)) return;

    if (!lane.hotwords.isListening && isBargeInCancel(trimmed)) {
      if (this.#tryBargeInInterrupt(utterance.speakerId, utterance.speakerName)) {
        process.stdout.write(
          `[t3-office:vakhter] STT (${utterance.speakerName}): "${trimmed.slice(0, 120)}" -> barge-in cancel\n`,
        );
        return;
      }
    }

    const transition = lane.hotwords.ingest({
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
      this.#silenceNow();
      if (this.#pollyTts) {
        warmPollyConnection(this.#pollyTts);
      }
      if (!this.#hasLaneVoiceActivity(lane)) {
        this.#armLaneListenTimer(lane, transition.transcript.length > 0);
      } else {
        this.#clearLaneListenTimer(lane);
      }
      this.#lastActiveSpeaker = {
        userId: utterance.speakerId,
        displayName: utterance.speakerName,
        expiresAt: Date.now() + 60_000,
      };
      const wakeAdapter = this.#resolveHostForSpeaker(utterance.speakerId, utterance.speakerName);
      this.#syncStatus({
        ...(wakeAdapter ? { hostId: wakeAdapter.id } : {}),
        ...(wakeAdapter && this.#threadIdByHostId.has(wakeAdapter.id)
          ? { threadId: this.#threadIdByHostId.get(wakeAdapter.id)! }
          : {}),
        lastError: null,
      });
      void this.#playChimeSafe("wake").then(() => this.#syncKeepalive());
      return;
    }

    if (transition.action === "append") {
      if (!this.#hasLaneVoiceActivity(lane)) {
        this.#armLaneListenTimer(lane, transition.transcript.length > 0);
      } else {
        this.#clearLaneListenTimer(lane);
      }
      this.#syncStatus({ lastError: null });
      return;
    }

    if (transition.action === "cancel") {
      this.#silenceNow();
      this.#clearLaneListenTimer(lane);
      lane.pendingManualSubmit = false;
      this.#syncStatus();
      this.#syncKeepalive();
      void this.#playChimeSafe("cancel");
      return;
    }

    if (transition.action === "submit") {
      this.#silenceNow();
      this.#clearLaneListenTimer(lane);
      lane.pendingManualSubmit = false;
      const routedAdapter = this.#resolveHostForSpeaker(utterance.speakerId, utterance.speakerName);
      if (!routedAdapter) {
        this.#syncStatus({ lastError: "No connected T3 Code host available for Вахтёр." });
        void this.#playChimeSafe("error");
        return;
      }
      this.#enqueueHostTurn(routedAdapter, transition.prompt, transition.displayCommand, {
        userId: utterance.speakerId,
        displayName: utterance.speakerName,
      });
    }
  }

  #enqueueHostTurn(
    adapter: T3HostAdapter,
    prompt: string,
    displayCommand: string,
    speaker: { readonly userId: string; readonly displayName: string } | null,
  ): void {
    if (this.#pollyTts) {
      warmPollyConnection(this.#pollyTts);
    }
    const hostLane = this.#getOrCreateHostLane(adapter.id);
    hostLane.queue.push({ adapter, prompt, displayCommand, speaker });
    this.#syncStatus({
      hostId: adapter.id,
      threadId: this.#threadIdByHostId.get(adapter.id) ?? this.#status.threadId,
      lastCommand: displayCommand,
      lastError: null,
    });
    void this.#drainHostLane(hostLane);
  }

  async #drainHostLane(hostLane: HostLane): Promise<void> {
    if (hostLane.draining) return;
    hostLane.draining = true;
    try {
      while (!this.#disposed && this.#status.connected && hostLane.queue.length > 0) {
        const first = hostLane.queue[0]!;
        const otherSpeakerAt = hostLane.queue.findIndex(
          ({ speaker }) => speaker?.userId !== first.speaker?.userId,
        );
        const batch = hostLane.queue.splice(
          0,
          otherSpeakerAt === -1 ? hostLane.queue.length : otherSpeakerAt,
        );
        const mergedPrompt = batch.map((t) => t.prompt).join("\n");
        const mergedDisplay = batch.map((t) => t.displayCommand).join(" ");
        await this.#executeCommand(
          hostLane,
          first.adapter,
          mergedPrompt,
          mergedDisplay,
          first.speaker,
        );
      }
    } finally {
      hostLane.draining = false;
      this.#syncStatus();
      this.#syncKeepalive();
    }
  }

  #syncKnownThreadsFromRegistry(): void {
    const rawThreads = this.#hosts.getAllRawThreads?.() ?? [];
    if (rawThreads.length === 0) return;
    const summaries = this.#hosts.getHostSummaries();
    const ownerByHost = new Map(summaries.map((s) => [s.id, s.ownerName?.trim() || s.name]));

    const grouped = new Map<string, T3ThreadSummary[]>();
    for (const t of rawThreads) {
      if (!isVakhterThreadTitle(t.title)) continue;
      let list = grouped.get(t.hostId);
      if (!list) {
        list = [];
        grouped.set(t.hostId, list);
      }
      list.push(t);
    }

    for (const [hostId, list] of grouped.entries()) {
      if (this.#threadIdByHostId.has(hostId)) continue;
      const canonical = vakhterThreadTitle(ownerByHost.get(hostId) ?? hostId);
      const exact = list.find((t) => t.title.trim() === canonical);
      const picked = exact ?? list[0]!;
      this.#threadIdByHostId.set(hostId, picked.id);
      this.#discoveredHosts.add(hostId);
    }
  }

  async #discoverExistingThreadForHost(
    adapter: T3HostAdapter,
    ownerName: string,
  ): Promise<string | null> {
    const cached = this.#threadIdByHostId.get(adapter.id);
    if (cached) return cached;

    this.#syncKnownThreadsFromRegistry();
    const fromRegistry = this.#threadIdByHostId.get(adapter.id);
    if (fromRegistry) return fromRegistry;

    if (this.#discoveredHosts.has(adapter.id)) return null;
    this.#discoveredHosts.add(adapter.id);

    if (!adapter.callMcpTool) return null;
    const canonical = vakhterThreadTitle(ownerName);
    const searchThreads = async (archived: boolean): Promise<string | null> => {
      const raw = await adapter.callMcpTool!("t3_thread_list", {
        allProjects: true,
        titleContains: "Вахтёр",
        archived,
        limit: 10,
      });
      const rec =
        typeof raw === "object" && raw !== null ? (raw as Record<string, unknown>) : null;
      const threads = Array.isArray(rec?.threads) ? rec.threads : [];
      let fallbackId: string | null = null;
      for (const entry of threads) {
        if (typeof entry !== "object" || entry === null) continue;
        const item = entry as Record<string, unknown>;
        const id =
          typeof item.id === "string"
            ? item.id
            : typeof item.threadId === "string"
              ? item.threadId
              : null;
        const title = typeof item.title === "string" ? item.title.trim() : "";
        if (!id || !isVakhterThreadTitle(title)) continue;
        if (title === canonical) {
          return id;
        }
        if (!fallbackId) fallbackId = id;
      }
      return fallbackId;
    };

    try {
      const activeId = await searchThreads(false);
      if (activeId) {
        this.#threadIdByHostId.set(adapter.id, activeId);
        return activeId;
      }
      const archivedId = await searchThreads(true);
      if (archivedId) {
        await adapter.unarchiveThread(archivedId).catch(() => undefined);
        this.#threadIdByHostId.set(adapter.id, archivedId);
        return archivedId;
      }
    } catch {
      void 0;
    }
    return null;
  }

  async #sendToCanonicalThread(
    adapter: T3HostAdapter,
    ownerName: string,
    prompt: string,
    initiatorName: string | null,
    isDemo: boolean,
    attachments: readonly UploadAttachmentInput[],
  ): Promise<string> {
    let threadId = await this.#discoverExistingThreadForHost(adapter, ownerName);
    if (threadId) {
      const followup = isDemo ? prompt : buildFollowupPrompt(prompt, ownerName, initiatorName);
      try {
        await adapter.sendMessage(threadId, followup, "steer", attachments);
        return threadId;
      } catch {
        try {
          await adapter.unarchiveThread(threadId);
          await adapter.sendMessage(threadId, followup, "steer", attachments);
          return threadId;
        } catch {
          this.#threadIdByHostId.delete(adapter.id);
          threadId = null;
        }
      }
    }

    const launched = await adapter.launchThread({
      title: vakhterThreadTitle(ownerName),
      scratch: true,
      message: isDemo ? prompt : buildInitialPrompt(prompt, this.#status.channelName, ownerName),
      attachments,
      runtimeMode: "full-access",
      interactionMode: "default",
    });
    this.#threadIdByHostId.set(adapter.id, launched);
    return launched;
  }

  async #executeCommand(
    hostLane: HostLane,
    adapter: T3HostAdapter,
    prompt: string,
    displayCommand: string,
    speaker: { readonly userId: string; readonly displayName: string } | null,
  ): Promise<void> {
    const myCancelToken = hostLane.cancelToken;
    hostLane.inFlight = true;
    if (speaker) {
      const active = {
        userId: speaker.userId,
        displayName: speaker.displayName,
        expiresAt: Date.now() + this.#turnTimeoutMs,
      };
      hostLane.activeSpeaker = active;
      this.#lastActiveSpeaker = active;
    }
    this.#syncStatus({
      hostId: adapter.id,
      lastCommand: displayCommand,
      lastError: null,
    });
    void this.#playChimeSafe("ack").then(() => this.#syncKeepalive());

    try {
      const turnStartedAt = Date.now();
      const hostSummary = this.#hosts.getHostSummaries().find((h) => h.id === adapter.id) ?? null;
      const ownerName = hostSummary?.ownerName?.trim() || adapter.ownerName?.trim() || adapter.name;
      const initiatorName = speaker?.displayName ?? hostLane.activeSpeaker?.displayName ?? null;

      let threadId = await this.#discoverExistingThreadForHost(adapter, ownerName);
      const knownAssistantIds = new Set<string>();
      let previousMessageCount = 0;

      if (threadId) {
        try {
          const readFast = adapter.readThreadLatest
            ? () => adapter.readThreadLatest!(threadId!)
            : () => adapter.readThread(threadId!);
          const snapshot = await readFast();
          previousMessageCount = snapshot.messages.length;
          for (const msg of snapshot.messages) {
            if (msg.role === "assistant") {
              knownAssistantIds.add(msg.id);
            }
          }
          const followup = buildFollowupPrompt(prompt, ownerName, initiatorName);
          try {
            await adapter.sendMessage(threadId, followup, "steer");
          } catch {
            await adapter.unarchiveThread(threadId);
            await adapter.sendMessage(threadId, followup, "steer");
          }
          this.#syncStatus({ hostId: adapter.id, threadId });
        } catch {
          this.#threadIdByHostId.delete(adapter.id);
          threadId = null;
        }
      }

      if (!threadId) {
        threadId = await adapter.launchThread({
          title: vakhterThreadTitle(ownerName),
          scratch: true,
          message: buildInitialPrompt(prompt, this.#status.channelName, ownerName),
          runtimeMode: "full-access",
          interactionMode: "default",
        });
        this.#threadIdByHostId.set(adapter.id, threadId);
        this.#syncStatus({ hostId: adapter.id, threadId });
      }

      if (hostLane.cancelToken !== myCancelToken || this.#disposed || !this.#status.connected) {
        return;
      }

      let speculativeText: string | null = null;
      let speculativePromise: Promise<{ mimeType: string; bytes: Uint8Array } | null> | null = null;
      const useStreamingTts = Boolean(
        (this.#pollyTts || this.#azureSpeech) && this.#output?.playPcm48kStereoStream,
      );

      const replyRaw = await this.#waitForAssistantReply(
        hostLane,
        myCancelToken,
        adapter,
        threadId,
        knownAssistantIds,
        previousMessageCount,
        useStreamingTts
          ? undefined
          : (candidateRaw) => {
              const clean = cleanTextForSpeech(candidateRaw);
              if (clean.length === 0 || clean === speculativeText) return;
              speculativeText = clean;
              speculativePromise = this.#synthesizeSpeechWithFallback(adapter, clean).catch(
                () => null,
              );
            },
      );
      const waitMs = Date.now() - turnStartedAt;

      if (hostLane.cancelToken !== myCancelToken || this.#disposed || !this.#status.connected) {
        return;
      }

      const spokenText = cleanTextForSpeech(replyRaw);
      if (spokenText.length === 0) {
        this.#syncStatus({ lastReply: replyRaw.trim() || null });
        return;
      }

      try {
        await this.#speakCleanedText(spokenText, {
          primaryAdapter: adapter,
          isCancelled: () => hostLane.cancelToken !== myCancelToken,
          speculativePromise: speculativeText === spokenText ? speculativePromise : null,
          waitMs,
          logLabel: ownerName,
        });
      } catch (ttsErr) {
        const msg = ttsErr instanceof Error ? ttsErr.message : String(ttsErr);
        process.stderr.write(`[t3-office:vakhter] TTS playback failed: ${msg}\n`);
        this.#syncStatus({ lastError: `TTS: ${msg}` });
        await this.#playChimeSafe("error");
      }
    } catch (err) {
      if (hostLane.cancelToken !== myCancelToken) return;
      const msg = err instanceof Error ? err.message : String(err);
      process.stderr.write(`[t3-office:vakhter] Command execution failed: ${msg}\n`);
      this.#errorUntil = Date.now() + 3_000;
      this.#syncStatus({ lastError: msg });
      await this.#playChimeSafe("error");
      if (!this.#disposed && this.#status.connected) {
        setTimeout(() => {
          if (!this.#disposed && this.#status.connected && this.#status.phase === "error") {
            this.#syncStatus();
          }
        }, 3_000);
      }
    } finally {
      hostLane.inFlight = false;
      this.#syncStatus();
      this.#syncKeepalive();
    }
  }

  async #speakCleanedText(
    spokenText: string,
    opts: {
      readonly primaryAdapter: T3HostAdapter | null;
      readonly isCancelled?: () => boolean;
      readonly speculativePromise?: Promise<{ mimeType: string; bytes: Uint8Array } | null> | null;
      readonly waitMs?: number;
      readonly logLabel: string;
    },
  ): Promise<boolean> {
    const mySpeechGen = this.#speechGen;
    const isActive = () =>
      !this.#disposed &&
      this.#status.connected &&
      this.#output !== null &&
      this.#speechGen === mySpeechGen &&
      !(opts.isCancelled?.() ?? false);

    for (let quietAttempt = 0; quietAttempt < 4; quietAttempt += 1) {
      if (this.#pollyTts) {
        warmPollyConnection(this.#pollyTts);
      }

      const quietReady = await this.#waitForQuietWindow(isActive);
      if (!quietReady || !isActive()) {
        return false;
      }

      this.#speakingCount += 1;
      for (const lane of this.#speakerLanes.values()) {
        this.#clearLaneListenTimer(lane);
      }
      this.#output?.stopListeningKeepalive?.();
      this.#syncStatus({ lastReply: spokenText, lastError: null });

      const ttsAbort = new AbortController();
      this.#activeTtsAborts.add(ttsAbort);
      let yieldToHuman = false;

      try {
        if (this.#pollyTts && this.#output?.playPcm48kStereoStream) {
          try {
            const { stream, ttfbMs } = await openPollyTtsPcm48kStereoStream(
              spokenText,
              this.#pollyTts,
              ttsAbort.signal,
            );
            if (!isActive()) {
              stream.destroy();
              return false;
            }
            if (this.#isAnyHumanSpeaking()) {
              stream.destroy();
              yieldToHuman = true;
            } else if (this.#output?.playPcm48kStereoStream) {
              const playStartedAt = Date.now();
              await this.#output.playPcm48kStereoStream(stream);
              const playMs = Date.now() - playStartedAt;
              const waitPart = opts.waitMs !== undefined ? `wait=${opts.waitMs}ms ` : "";
              process.stdout.write(
                `[t3-office:vakhter] Turn timing (${opts.logLabel}): ${waitPart}polly_ttfb=${ttfbMs}ms voice=${this.#pollyTts.voice} play=${playMs}ms\n`,
              );
              return true;
            } else {
              stream.destroy();
              return false;
            }
          } catch (pollyErr) {
            if (ttsAbort.signal.aborted || !isActive()) {
              return false;
            }
            const msg = pollyErr instanceof Error ? pollyErr.message : String(pollyErr);
            process.stderr.write(
              `[t3-office:vakhter] Amazon Polly TTS failed (${msg}); falling back to Azure/T3/local TTS\n`,
            );
          }
        }

        if (!yieldToHuman && isActive() && this.#azureSpeech && this.#output?.playPcm48kStereoStream) {
          try {
            const { stream, ttfbMs } = await openAzureNeuralTtsPcm48kStereoStream(
              spokenText,
              this.#azureSpeech,
              ttsAbort.signal,
            );
            if (!isActive()) {
              stream.destroy();
              return false;
            }
            if (this.#isAnyHumanSpeaking()) {
              stream.destroy();
              yieldToHuman = true;
            } else if (this.#output?.playPcm48kStereoStream) {
              const playStartedAt = Date.now();
              await this.#output.playPcm48kStereoStream(stream);
              const playMs = Date.now() - playStartedAt;
              const waitPart = opts.waitMs !== undefined ? `wait=${opts.waitMs}ms ` : "";
              process.stdout.write(
                `[t3-office:vakhter] Turn timing (${opts.logLabel}): ${waitPart}azure_ttfb=${ttfbMs}ms play=${playMs}ms\n`,
              );
              return true;
            } else {
              stream.destroy();
              return false;
            }
          } catch (azureErr) {
            if (ttsAbort.signal.aborted || !isActive()) {
              return false;
            }
            const msg = azureErr instanceof Error ? azureErr.message : String(azureErr);
            process.stderr.write(
              `[t3-office:vakhter] Azure Neural TTS failed (${msg}); falling back to T3/local TTS\n`,
            );
          }
        }

        if (!yieldToHuman && isActive()) {
          const ttsStartedAt = Date.now();
          let synthesized: { mimeType: string; bytes: Uint8Array } | null = null;
          let prewarmed = false;
          if (opts.speculativePromise) {
            synthesized = await opts.speculativePromise;
            prewarmed = synthesized !== null;
          }
          if (!synthesized && isActive()) {
            synthesized = await this.#synthesizeSpeechWithFallback(opts.primaryAdapter, spokenText);
          }
          const ttsMs = Date.now() - ttsStartedAt;
          if (synthesized && isActive() && this.#output) {
            if (this.#isAnyHumanSpeaking()) {
              yieldToHuman = true;
            } else {
              const playStartedAt = Date.now();
              await this.#output.playEncodedAudio(synthesized.bytes, synthesized.mimeType);
              const playMs = Date.now() - playStartedAt;
              const waitPart = opts.waitMs !== undefined ? `wait=${opts.waitMs}ms ` : "";
              process.stdout.write(
                `[t3-office:vakhter] Turn timing (${opts.logLabel}): ${waitPart}tts=${ttsMs}ms${prewarmed ? " (prewarmed)" : ""} play=${playMs}ms\n`,
              );
              return true;
            }
          }
        }

        if (!yieldToHuman) {
          return false;
        }
      } finally {
        this.#activeTtsAborts.delete(ttsAbort);
        this.#speakingCount = Math.max(0, this.#speakingCount - 1);
        if (this.#speakingCount === 0 && !this.#disposed && this.#status.connected) {
          for (const lane of this.#speakerLanes.values()) {
            if (lane.hotwords.isListening && !this.#hasLaneVoiceActivity(lane) && !lane.listenTimer) {
              this.#armLaneListenTimer(lane, lane.hotwords.activeTranscript.length > 0);
            }
          }
        }
      }
    }
    return false;
  }

  async synthesizeAgentSpeech(hostId: string, text: string): Promise<Uint8Array> {
    const polly = this.#pollyTts;
    const azure = this.#azureSpeech;
    const cloudVoices = [
      ...(polly ? [() => openPollyTtsPcm48kStereoStream(text, polly)] : []),
      ...(azure ? [() => openAzureNeuralTtsPcm48kStereoStream(text, azure)] : []),
    ];
    for (const openVoice of cloudVoices) {
      try {
        const { stream } = await openVoice();
        return await buffer(stream);
      } catch (cloudErr) {
        const msg = cloudErr instanceof Error ? cloudErr.message : String(cloudErr);
        process.stderr.write(`[t3-office:vakhter] Cloud TTS failed for an agent (${msg})\n`);
      }
    }
    const { bytes } = await this.#synthesizeSpeechWithFallback(this.#hosts.getAdapter(hostId), text);
    return decodeToPcm48kStereo(bytes);
  }

  async #synthesizeSpeechWithFallback(
    primaryAdapter: T3HostAdapter | null,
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

    if (primaryAdapter) {
      const primarySummary = summaries.find((s) => s.id === primaryAdapter.id);
      if (primarySummary?.ttsAvailable) {
        addCandidate(primaryAdapter);
      }
    }
    for (const summary of summaries) {
      if (!summary.connected || !summary.enabled || !summary.ttsAvailable) continue;
      addCandidate(this.#hosts.getAdapter(summary.id));
    }
    if (primaryAdapter) {
      addCandidate(primaryAdapter);
    }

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
    hostLane: HostLane,
    cancelToken: number,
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

    while (
      !this.#disposed &&
      this.#status.connected &&
      hostLane.cancelToken === cancelToken &&
      Date.now() < deadline
    ) {
      await new Promise((resolve) => setTimeout(resolve, this.#pollIntervalMs));
      if (this.#disposed || !this.#status.connected || hostLane.cancelToken !== cancelToken) {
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

    if (this.#disposed || !this.#status.connected || hostLane.cancelToken !== cancelToken) {
      return "";
    }

    throw new Error("Вахтёр не дождался ответа от агента T3 (таймаут).");
  }

  #resolveHostForSpeaker(speakerId: string, speakerName: string): T3HostAdapter | null {
    const summaries = this.#hosts.getHostSummaries();
    const normalizedDiscordId =
      speakerId.length > 0
        ? speakerId.startsWith("u:discord:")
          ? speakerId
          : `u:discord:${speakerId}`
        : "";
    const normName = speakerName.trim().toLowerCase();

    for (const summary of summaries) {
      if (!summary.connected || !summary.enabled) continue;
      const owned = this.#hosts.isHostOwner
        ? (normalizedDiscordId.length > 0 &&
            this.#hosts.isHostOwner(summary.id, normalizedDiscordId, speakerName)) ||
          this.#hosts.isHostOwner(summary.id, speakerId, speakerName)
        : normName.length > 0 && summary.ownerName.trim().toLowerCase() === normName;
      if (owned) {
        const adapter = this.#hosts.getAdapter(summary.id);
        if (adapter) return adapter;
      }
    }

    return this.#resolveFirstAvailableHost();
  }

  #resolveSttHost(): T3HostAdapter | null {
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

  #resolveFirstAvailableHost(): T3HostAdapter | null {
    const summaries = this.#hosts.getHostSummaries();
    if (this.#preferredHostId) {
      const preferred = summaries.find(
        (s) => s.id === this.#preferredHostId && s.connected && s.enabled,
      );
      if (preferred) {
        const adapter = this.#hosts.getAdapter(preferred.id);
        if (adapter) return adapter;
      }
    }
    for (const summary of summaries) {
      if (!summary.connected || !summary.enabled) continue;
      if (this.#threadIdByHostId.has(summary.id)) {
        const adapter = this.#hosts.getAdapter(summary.id);
        if (adapter) return adapter;
      }
    }
    for (const summary of summaries) {
      if (!summary.connected || !summary.enabled) continue;
      const adapter = this.#hosts.getAdapter(summary.id);
      if (adapter) return adapter;
    }
    return null;
  }

  #armLaneListenTimer(lane: SpeakerLane, hasPayload: boolean): void {
    this.#clearLaneListenTimer(lane);
    if (this.#hasLaneVoiceActivity(lane) || this.#speakingCount > 0) {
      return;
    }
    const timeoutMs = hasPayload
      ? Math.min(this.#listenTimeoutMs, this.#payloadSubmitTimeoutMs)
      : this.#listenTimeoutMs;
    lane.listenTimer = setTimeout(() => {
      lane.listenTimer = null;
      if (this.#disposed || !this.#status.connected) return;
      if (this.#hasLaneVoiceActivity(lane) || this.#speakingCount > 0) {
        return;
      }
      const flushed = lane.hotwords.forceSubmit();
      if (!flushed || isTrivialFillerPayload(flushed.displayCommand)) {
        this.#syncStatus();
        this.#syncKeepalive();
        if (!flushed) {
          void this.#playChimeSafe("cancel");
        }
        return;
      }
      const adapter = this.#resolveHostForSpeaker(lane.speakerId, lane.speakerName);
      if (!adapter) {
        this.#syncStatus();
        this.#syncKeepalive();
        void this.#playChimeSafe("error");
        return;
      }
      this.#enqueueHostTurn(adapter, flushed.prompt, flushed.displayCommand, {
        userId: lane.speakerId,
        displayName: lane.speakerName,
      });
    }, timeoutMs);
  }

  #clearLaneListenTimer(lane: SpeakerLane): void {
    if (lane.listenTimer) {
      clearTimeout(lane.listenTimer);
      lane.listenTimer = null;
    }
  }

  async #playChimeSafe(kind: "wake" | "ack" | "cancel" | "error"): Promise<void> {
    if (!this.#output) return;
    if (kind !== "wake" && this.#isAnyHumanSpeaking()) {
      return;
    }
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
