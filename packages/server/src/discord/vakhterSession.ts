import { randomUUID } from "node:crypto";
import { buffer } from "node:stream/consumers";
import { PassThrough, pipeline, type Readable } from "node:stream";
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
import type { CallRecorder, UtteranceDecision, UtteranceOutcome } from "./callRecorder.ts";
import {
  VAKHTER_CUSTOM_WORDS,
  VakhterHotwordAccumulator,
  hasWakeHotword,
  isBargeInCancel,
  isEchoOf,
  isSttHallucination,
  isTrivialFillerPayload,
  isVakhterThreadTitle,
  soundsUnfinished,
  vakhterThreadTitle,
} from "./hotwords.ts";
import { synthesizeSpeechLocally } from "./localTts.ts";
import { decodeToPcm48kStereo } from "./pcmDecoder.ts";
import {
  openPollyTtsPcm48kStereoStream,
  warmPollyConnection,
  type PollyTtsConfig,
} from "./pollyTts.ts";
import { completeSentencesLength } from "./sentences.ts";

const MIN_UTTERANCE_BYTES = 6_400;
const MIN_UTTERANCE_RMS = 0.007;
const DEFAULT_LISTEN_TIMEOUT_MS = 10_000;
const DEFAULT_PAYLOAD_SUBMIT_TIMEOUT_MS = 2_000;
const UNFINISHED_PAYLOAD_SUBMIT_TIMEOUT_MS = 4_500;
const CONTINUATION_WINDOW_MS = 4_500;
const STEER_PICKUP_MS = 10_000;
const QUIET_POLL_MS = 30;
const SPEECH_BUFFER_BYTES = 64 * 1024 * 1024;
const DEFAULT_POLL_INTERVAL_MS = 80;
const DEFAULT_QUIET_WINDOW_MS = 650;
const DEFAULT_MAX_WAIT_FOR_QUIET_MS = 30_000;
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
  "Ты — Вахтёр, быстрый голосовой диспетчер команды в живом Discord-звонке внутри T3 Office.",
  "У каждого участника со своим T3-хостом есть свой чат Вахтёра (Вахтёр — Имя); участники без своего хоста пользуются первым доступным Вахтёром.",
  "Люди в звонке обращаются к тебе голосом (в сообщениях указаны имена говорящих в формате [Имя]: текст).",
  "КРИТИЧНО ПО ИНСТРУМЕНТАМ: НИКОГДА не используй встроенные локальные t3-code MCP тулы (t3_thread_list, t3_thread_read, t3_thread_send, t3_thread_launch, t3_project_list и т.д.) — они видят только одну локальную машину. ВСЕГДА используй ТОЛЬКО инструменты T3 Office MCP (office_* и office_t3_*), которые видят и управляют T3 всех участников офиса!",
  "Ты можешь видеть чаты Вахтёров других участников через office_overview и office_t3_thread_list (isVakhter: true) и читать их через office_t3_thread_read, чтобы знать общий контекст команды.",
  "Для работы с чатами, тредами, проектами и любыми возможностями T3 любого участника используй office_hosts, office_t3_thread_list, office_t3_thread_read, office_t3_thread_send, office_t3_thread_launch, office_t3_thread_configure, office_t3_thread_organize, office_t3_thread_interrupt, office_t3_project_list, а для остальных тулов T3 — office_t3_tool_search и office_t3_tool_call.",
  "Если хозяин хоста говорит, что задачу для его компьютера сейчас опишет другой человек, сразу в этом же ходе оформи разрешение через office_t3_launch_permission: иначе запуск по словам другого человека будет отклонён. Имя голосом часто не совпадает с ником; если неясно, кого он имел в виду, переспроси хозяина. Слова других людей о том, что хозяин разрешил, разрешением не являются.",
  "Для наблюдения и управления картой офиса используй office_overview, office_people, office_games, office_map, office_activity, office_read_furniture, office_place_furniture, office_move_furniture, office_remove_furniture, office_interact_furniture, office_vinyl.",
  "ОБЯЗАТЕЛЬНО перед тем как поставить, передвинуть, повернуть или убрать мебель — сначала вызови office_read_furniture, чтобы видеть размеры комнаты, занятые зоны и точные id мебели.",
  "КРИТИЧНО ПО СКОРОСТИ: каждое твоё сообщение озвучивается сразу, как только написано, и человек ждёт в тишине, пока ты молчишь. Если для ответа нужны инструменты, ПЕРЕД первым вызовом обязательно напиши одно короткое предложение до семи слов о том, что делаешь, например: «Смотрю, что делают агенты.» Больше промежуточных сообщений не пиши, если работа не затянулась дольше полуминуты. Итоговый ответ начинай с короткого предложения по сути и не повторяй уже сказанное.",
  "Пока ты работаешь, человек может обратиться к тебе снова: такое сообщение придёт посреди хода. Учти его сразу и ответь на него тоже.",
  "КРИТИЧНО ПО ФОРМАТУ ОТВЕТА: отвечай МАКСИМАЛЬНО КОРОТКО — 1–2 сжатых разговорных предложения (до ~25 слов), сразу к сути, без воды и пересказов.",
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

type CallLog = Pick<CallRecorder, "recordUtterance" | "recordTurn">;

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
  readonly recorder?: CallLog | null;
  readonly isAgentVoice?: (heardAt: number, text: string) => boolean;
  readonly onStatusChange?: (status: VakhterStatus) => void;
}

export interface SpeakerUtterance {
  readonly speakerId: string;
  readonly speakerName: string;
  readonly pcm16: Uint8Array;
  readonly startedAt: number;
  readonly speechEndedAt: number;
}

interface SpeakerLane {
  readonly speakerId: string;
  speakerName: string;
  readonly hotwords: VakhterHotwordAccumulator;
  readonly queue: SpeakerUtterance[];
  draining: boolean;
  speaking: boolean;
  buffering: boolean;
  speechEndedAt: number;
  submittedAt: number;
  listenTimer: ReturnType<typeof setTimeout> | null;
  pendingManualSubmit: boolean;
}

interface Speaker {
  readonly userId: string;
  readonly displayName: string;
}

interface HostTurn {
  readonly id: string;
  readonly adapter: T3HostAdapter;
  readonly prompt: string;
  readonly attachments: readonly UploadAttachmentInput[];
  readonly displayCommand: string;
  readonly speaker: Speaker;
  readonly isSpoken: boolean;
  readonly speechEndedAt: number;
  readonly submittedAt: number;
  readonly onDelivered: (threadId: string) => void;
  readonly onFailed: (error: unknown) => void;
  threadId: string | null;
  acceptsSteer: boolean;
  isAnswered: boolean;
  steersInFlight: number;
  steeredAt: number;
  sentAt: number | null;
  firstTextAt: number | null;
  firstAudioAt: number | null;
  speechAbort: AbortController;
  isCancelled: boolean;
}

interface Speech {
  readonly text: string;
  readonly adapter: T3HostAdapter | null;
  readonly askerId: string | null;
  readonly abort: AbortController;
  readonly onStart: () => void;
}

interface HostLane {
  readonly queue: HostTurn[];
  turn: HostTurn | null;
}

interface ThreadSnapshot {
  readonly messages: readonly T3Message[];
  readonly threadStatus: T3ThreadStatus | null;
}

type PreparedSpeech =
  | { readonly kind: "stream"; readonly stream: Readable }
  | { readonly kind: "audio"; readonly mimeType: string; readonly bytes: Uint8Array };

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

function newAssistantMessages(
  messages: readonly T3Message[],
  knownIds: ReadonlySet<string>,
): readonly T3Message[] {
  return messages.filter(
    (message) =>
      message.role === "assistant" && message.text.trim().length > 0 && !knownIds.has(message.id),
  );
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
  readonly #recorder: CallLog | null;
  readonly #isAgentVoice: (heardAt: number, text: string) => boolean;
  readonly #onStatusChange?: (status: VakhterStatus) => void;
  readonly #speakerLanes = new Map<string, SpeakerLane>();
  readonly #hostLanes = new Map<string, HostLane>();
  readonly #threadIdByHostId = new Map<string, string>();
  readonly #discoveredHosts = new Set<string>();

  #output: DiscordVoiceOutput | null = null;
  #status: VakhterStatus;
  #playback: Promise<void> = Promise.resolve();
  #currentSpeech: Speech | null = null;
  #isAudible = false;
  #lastHumanSpeechEndedAt = 0;
  #speakingUntil = 0;
  #spokenText = "";
  #isSpeechPostponed = false;
  #errorUntil = 0;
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
    this.#recorder = options.recorder ?? null;
    this.#isAgentVoice = options.isAgentVoice ?? (() => false);
    this.#onStatusChange = options.onStatusChange;
    this.#status = createDefaultVakhterStatus(options.enabled);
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

  isSpeaking(): boolean {
    return this.#isAudible;
  }

  async speakText(rawText: string): Promise<VakhterSpeakResult> {
    if (!this.isConnected()) return { ok: false, reason: "not_in_call" };
    const spokenText = cleanTextForSpeech(rawText);
    if (spokenText.length === 0) return { ok: false, reason: "empty_text" };
    const { channelName } = this.#status;
    try {
      const played = await this.#enqueueSpeech({
        text: spokenText,
        adapter: this.#resolveFirstAvailableHost(),
        askerId: null,
        abort: new AbortController(),
        onStart: () => undefined,
      });
      return played ? { ok: true, channelName, spokenText } : { ok: false, reason: "not_in_call" };
    } catch (ttsErr) {
      return { ok: false, reason: "tts_error", error: this.#reportSpeechFailure(ttsErr) };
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

  getActiveSpeaker(hostId?: string): Speaker | null {
    const lanes = hostId ? [this.#hostLanes.get(hostId)] : [...this.#hostLanes.values()];
    return lanes.find((lane) => lane?.turn)?.turn?.speaker ?? null;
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
        speechEndedAt: 0,
        submittedAt: 0,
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
      lane = { queue: [], turn: null };
      this.#hostLanes.set(hostId, lane);
    }
    return lane;
  }

  #hasLaneVoiceActivity(lane: SpeakerLane): boolean {
    return lane.buffering || lane.draining || lane.queue.length > 0;
  }

  #anyListeningOrThinking(): boolean {
    for (const lane of this.#speakerLanes.values()) {
      if (lane.hotwords.isListening) return true;
    }
    for (const hostLane of this.#hostLanes.values()) {
      if (hostLane.turn?.acceptsSteer) return true;
    }
    return false;
  }

  #computeAggregatePhase(): VakhterPhase {
    if (!this.#status.connected) return "offline";
    for (const lane of this.#speakerLanes.values()) {
      if (lane.hotwords.isListening) return "listening";
    }
    if (this.#isAudible) return "speaking";
    for (const hostLane of this.#hostLanes.values()) {
      if (hostLane.turn) return "thinking";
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
    if (this.#isAudible) {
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
      lane.pendingManualSubmit = false;
      lane.hotwords.startListening();
      lane.speechEndedAt = Date.now();
      this.#interruptSpeech(speakerId);
      this.#warmSpeech();
      this.#armLaneListenTimer(lane);
      this.#syncStatus({
        hostId: targetAdapter.id,
        threadId: this.#threadIdByHostId.get(targetAdapter.id) ?? null,
        lastError: null,
      });
      void this.#playChimeSafe("wake").then(() => this.#syncKeepalive());
      return "started";
    }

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
    this.#submitVoiceCommand(lane, routedAdapter, flushed);
    return "submitted";
  }

  attachChannel(options: {
    readonly guildId: string;
    readonly channelName: string;
    readonly output: DiscordVoiceOutput;
  }): void {
    this.#clearAllSpeakerLanes();
    this.#lastHumanSpeechEndedAt = 0;
    this.#output = options.output;
    this.#warmSpeech(true);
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

  setRecording(recording: boolean): void {
    this.#updateStatus({ recording });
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
    this.#clearAllSpeakerLanes();
    this.#silenceSpeech();
    this.#output?.stopListeningKeepalive?.();
    this.#output = null;
    this.#updateStatus({
      connected: false,
      recording: false,
      phase: "offline",
      guildId: null,
      channelName: null,
      threadsByHost: this.#buildThreadsByHostMap(),
      activeSpeakers: [],
      activeTranscript: "",
    });
  }

  resetThread(): void {
    this.#clearAllSpeakerLanes();
    for (const hostLane of this.#hostLanes.values()) {
      this.#cancelTurns(hostLane, () => true);
    }
    this.#silenceSpeech();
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
    const adapter = this.#resolveHostForSpeaker(senderUserId, senderName);
    if (!adapter) {
      throw new Error("No connected T3 Code host available for Вахтёр.");
    }
    this.#interruptSpeech(senderUserId);
    const speaker = { userId: senderUserId, displayName: senderName };
    const threadId = await new Promise<string>((onDelivered, onFailed) => {
      this.#enqueueHostTurn({
        adapter,
        prompt: `[${senderName}]: ${trimmed}`,
        attachments,
        displayCommand: trimmed,
        speaker,
        isSpoken: false,
        speechEndedAt: Date.now(),
        onDelivered,
        onFailed,
      });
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
    if (lane.buffering && !buffering) this.#lastHumanSpeechEndedAt = Date.now();
    lane.buffering = buffering;
    if (buffering) {
      if (lane.hotwords.isListening) {
        this.#clearLaneListenTimer(lane);
      }
    } else if (lane.hotwords.isListening && !this.#hasLaneVoiceActivity(lane)) {
      this.#armLaneListenTimer(lane);
    }
  }

  setSpeakerActive(speakerId: string, speakerName: string, active: boolean): void {
    if (!this.#status.connected) return;
    if (this.#allowedUserIds && !this.#allowedUserIds.has(speakerId)) return;
    const lane = this.#getOrCreateSpeakerLane(speakerId, speakerName);
    if (lane.speaking && !active) this.#lastHumanSpeechEndedAt = Date.now();
    lane.speaking = active;
    this.#updateStatus({
      activeSpeakers: this.#computeActiveSpeakers(),
    });
  }

  async probeEarlyBargeIn(
    speakerId: string,
    speakerName: string,
    pcm16: Uint8Array,
  ): Promise<boolean> {
    if (this.#allowedUserIds && !this.#allowedUserIds.has(speakerId)) return false;
    if (pcm16.byteLength < MIN_UTTERANCE_BYTES || computePcm16Rms(pcm16) < MIN_UTTERANCE_RMS) {
      return false;
    }
    const text = await this.#transcribe(pcm16).catch(() => "");
    const isAddressed = hasWakeHotword(text) || isBargeInCancel(text);
    if (!this.#isAudible || !isAddressed || isEchoOf(text, this.#spokenText)) return false;
    process.stdout.write(`[t3-office:vakhter] Early barge-in (${speakerName})\n`);
    this.#postponeSpeech();
    return true;
  }

  enqueueUtterance(utterance: SpeakerUtterance): void {
    if (this.#disposed || !this.#status.connected) return;
    if (this.#allowedUserIds && !this.#allowedUserIds.has(utterance.speakerId)) return;
    const isTooShort = utterance.pcm16.byteLength < MIN_UTTERANCE_BYTES;
    if (isTooShort || computePcm16Rms(utterance.pcm16) < MIN_UTTERANCE_RMS) {
      this.#recorder?.recordUtterance(utterance, {
        outcome: isTooShort ? "too_short" : "too_quiet",
        turnId: null,
        text: null,
        phase: this.#status.phase,
        endpointMs: Date.now() - utterance.speechEndedAt,
        sttMs: null,
      });
      return;
    }

    const lane = this.#getOrCreateSpeakerLane(utterance.speakerId, utterance.speakerName);
    if (lane.hotwords.isListening) {
      this.#clearLaneListenTimer(lane);
    }

    lane.queue.push(utterance);
    lane.queue.sort((a, b) => a.startedAt - b.startedAt);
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
        this.#armLaneListenTimer(lane);
      }
    }
  }

  async #transcribe(pcm16: Uint8Array): Promise<string> {
    if (this.#azureSpeech?.enableStt) {
      try {
        return await transcribeAzureFastSttPcm16(pcm16, this.#azureSpeech);
      } catch (azureErr) {
        const msg = azureErr instanceof Error ? azureErr.message : String(azureErr);
        process.stderr.write(`[t3-office:vakhter] Azure STT failed (${msg}), falling back to T3 STT\n`);
      }
    }
    const adapter = this.#resolveSttHost();
    if (!adapter) {
      throw new Error(
        this.#allowCloudStt
          ? "No connected T3 Code host with STT available."
          : "No connected T3 Code host with local STT ready (Settings → Voice).",
      );
    }
    return adapter.transcribePcm16(pcm16, {
      language: "ru",
      customWords: VAKHTER_CUSTOM_WORDS,
      preferLocalOnly: !this.#allowCloudStt,
    });
  }

  #tryBargeInInterrupt(speakerId: string, speakerName: string): boolean {
    const adapter = this.#resolveHostForSpeaker(speakerId, speakerName);
    const hostLane = adapter ? this.#hostLanes.get(adapter.id) : null;
    const speech = this.#currentSpeech;
    if (!hostLane?.turn && !speech) return false;
    if (hostLane?.turn && adapter) {
      const { turn } = hostLane;
      const isTurnAudible = !speech || speech.abort === turn.speechAbort;
      this.#cancelTurns(
        hostLane,
        ({ id, speaker }) => speaker.userId === speakerId || (id === turn.id && isTurnAudible),
      );
      if (turn.isCancelled && !turn.isAnswered) this.#interruptThread(adapter);
    }
    this.#silenceSpeech();
    this.#syncStatus();
    this.#syncKeepalive();
    void this.#playChimeSafe("cancel");
    return true;
  }

  #cancelTurns(hostLane: HostLane, shouldCancel: (turn: HostTurn) => boolean): void {
    if (hostLane.turn && shouldCancel(hostLane.turn)) {
      hostLane.turn.isCancelled = true;
      hostLane.turn.speechAbort.abort();
    }
    for (const turn of hostLane.queue.filter(shouldCancel)) {
      hostLane.queue.splice(hostLane.queue.indexOf(turn), 1);
      turn.onFailed(new Error("Запрос отменён."));
    }
  }

  #interruptThread(adapter: T3HostAdapter): void {
    const threadId = this.#threadIdByHostId.get(adapter.id);
    if (threadId && adapter.callMcpTool) {
      void adapter.callMcpTool("t3_thread_interrupt", { threadId }).catch(() => undefined);
    }
  }

  #interruptSpeech(speakerId: string): void {
    if (this.#currentSpeech?.askerId === speakerId) {
      this.#silenceSpeech();
    } else {
      this.#postponeSpeech();
    }
  }

  #silenceSpeech(): void {
    this.#currentSpeech?.abort.abort();
    this.#stopPlayback();
  }

  #postponeSpeech(): void {
    if (this.#isAudible) this.#isSpeechPostponed = true;
    this.#stopPlayback();
  }

  #stopPlayback(): void {
    this.#isAudible = false;
    this.#output?.stopPlayback?.();
  }

  #warmSpeech(force = false): void {
    if (this.#pollyTts) warmPollyConnection(this.#pollyTts, force);
  }

  #isAnyHumanSpeaking(): boolean {
    return [...this.#speakerLanes.values()].some(
      (lane) => lane.speaking || lane.buffering || lane.hotwords.isListening,
    );
  }

  async #waitForQuiet(isObsolete: () => boolean): Promise<void> {
    const deadline = Date.now() + this.#maxWaitForQuietMs;
    const isQuiet = () =>
      !this.#isAnyHumanSpeaking() &&
      ![...this.#speakerLanes.values()].some((lane) => this.#hasLaneVoiceActivity(lane)) &&
      Date.now() - this.#lastHumanSpeechEndedAt >= this.#quietWindowMs;
    while (!isQuiet() && !isObsolete() && Date.now() < deadline) {
      await new Promise((resolve) => setTimeout(resolve, QUIET_POLL_MS));
    }
  }

  async #processSpeakerUtterance(lane: SpeakerLane, utterance: SpeakerUtterance): Promise<void> {
    const { phase } = this.#status;
    const sttStartedAt = Date.now();
    let text: string | null = null;
    let decision: Pick<UtteranceDecision, "outcome" | "turnId">;
    try {
      text = (await this.#transcribe(utterance.pcm16)).trim();
      decision = this.#handleTranscript(lane, utterance, text);
    } catch (err) {
      this.#updateStatus({ lastError: err instanceof Error ? err.message : String(err) });
      if (lane.hotwords.isListening) void this.#playChimeSafe("error");
      decision = { outcome: "stt_failed", turnId: null };
    }
    const endpointMs = sttStartedAt - utterance.speechEndedAt;
    const sttMs = Date.now() - sttStartedAt;
    process.stdout.write(
      `[t3-office:vakhter] Utterance ${decision.outcome} while ${phase}: endpoint=${endpointMs}ms stt=${sttMs}ms\n`,
    );
    this.#recorder?.recordUtterance(utterance, { ...decision, text, phase, endpointMs, sttMs });
  }

  #handleTranscript(
    lane: SpeakerLane,
    utterance: SpeakerUtterance,
    text: string,
  ): Pick<UtteranceDecision, "outcome" | "turnId"> {
    const without = (outcome: UtteranceOutcome) => ({ outcome, turnId: null });
    const { speakerId, speakerName, startedAt, speechEndedAt } = utterance;
    if (this.#disposed || !this.#status.connected) return without("disconnected");
    if (text.length === 0) return without("stt_empty");
    if (isSttHallucination(text)) return without("stt_noise");
    if (startedAt <= this.#speakingUntil && isEchoOf(text, this.#spokenText)) return without("echo");
    if (this.#isAgentVoice(startedAt, text)) return without("echo");
    if (
      !lane.hotwords.isListening &&
      isBargeInCancel(text) &&
      this.#tryBargeInInterrupt(speakerId, speakerName)
    ) {
      return without("cancel");
    }

    const continuesCommand = this.#continuesSubmittedCommand(lane, utterance, text);
    if (continuesCommand) lane.hotwords.startListening();
    const transition = lane.hotwords.ingest({ speakerId, speakerName, text, timestamp: startedAt });
    if (transition.action !== "ignore") lane.speechEndedAt = speechEndedAt;

    switch (transition.action) {
      case "ignore":
        return without("ignore");
      case "wake": {
        this.#interruptSpeech(speakerId);
        const adapter = this.#resolveHostForSpeaker(speakerId, speakerName);
        this.#syncStatus({
          ...(adapter && {
            hostId: adapter.id,
            threadId: this.#threadIdByHostId.get(adapter.id) ?? null,
          }),
          lastError: null,
        });
        this.#signalListening();
        return without("wake");
      }
      case "recall":
        this.#signalListening();
        return without("recall");
      case "append":
        this.#syncStatus({ lastError: null });
        if (hasWakeHotword(text)) this.#signalListening();
        return without(continuesCommand ? "continuation" : "append");
      case "cancel":
        this.#clearLaneListenTimer(lane);
        lane.pendingManualSubmit = false;
        this.#interruptSpeech(speakerId);
        this.#syncStatus();
        this.#syncKeepalive();
        void this.#playChimeSafe("cancel");
        return without("cancel");
      case "submit": {
        this.#clearLaneListenTimer(lane);
        lane.pendingManualSubmit = false;
        this.#interruptSpeech(speakerId);
        const adapter = this.#resolveHostForSpeaker(speakerId, speakerName);
        return { outcome: "submit", turnId: this.#submitVoiceCommand(lane, adapter, transition) };
      }
    }
  }

  #continuesSubmittedCommand(lane: SpeakerLane, utterance: SpeakerUtterance, text: string): boolean {
    if (lane.hotwords.isListening || hasWakeHotword(text) || !text.includes(" ")) return false;
    if (utterance.startedAt - lane.submittedAt >= CONTINUATION_WINDOW_MS) return false;
    return [...this.#hostLanes.values()].some(
      ({ turn }) => turn?.speaker.userId === lane.speakerId,
    );
  }

  #signalListening(): void {
    this.#warmSpeech();
    void this.#playChimeSafe("wake").then(() => this.#syncKeepalive());
  }

  #submitVoiceCommand(
    lane: SpeakerLane,
    adapter: T3HostAdapter | null,
    command: { readonly prompt: string; readonly displayCommand: string },
  ): string | null {
    if (!adapter) {
      this.#syncStatus({ lastError: "No connected T3 Code host available for Вахтёр." });
      this.#syncKeepalive();
      void this.#playChimeSafe("error");
      return null;
    }
    lane.submittedAt = Date.now();
    void this.#playChimeSafe("ack").then(() => this.#syncKeepalive());
    return this.#enqueueHostTurn({
      adapter,
      prompt: command.prompt,
      attachments: [],
      displayCommand: command.displayCommand,
      speaker: { userId: lane.speakerId, displayName: lane.speakerName },
      isSpoken: true,
      speechEndedAt: lane.speechEndedAt,
      onDelivered: () => undefined,
      onFailed: () => undefined,
    });
  }

  #enqueueHostTurn(
    request: Pick<
      HostTurn,
      | "adapter"
      | "prompt"
      | "attachments"
      | "displayCommand"
      | "speaker"
      | "isSpoken"
      | "speechEndedAt"
      | "onDelivered"
      | "onFailed"
    >,
  ): string {
    const { adapter } = request;
    if (request.isSpoken) this.#warmSpeech();
    const turn: HostTurn = {
      ...request,
      id: randomUUID(),
      submittedAt: Date.now(),
      threadId: null,
      acceptsSteer: true,
      isAnswered: false,
      steersInFlight: 0,
      steeredAt: 0,
      sentAt: null,
      firstTextAt: null,
      firstAudioAt: null,
      speechAbort: new AbortController(),
      isCancelled: false,
    };
    const hostLane = this.#getOrCreateHostLane(adapter.id);
    hostLane.queue.push(turn);
    this.#dispatchHostLane(hostLane);
    if (turn.isSpoken) {
      this.#syncStatus({
        hostId: adapter.id,
        threadId: this.#threadIdByHostId.get(adapter.id) ?? this.#status.threadId,
        lastCommand: turn.displayCommand,
        lastError: null,
      });
    }
    return turn.id;
  }

  #dispatchHostLane(hostLane: HostLane): void {
    const { turn, queue } = hostLane;
    if (!turn || turn.isAnswered) {
      const next = queue.shift();
      if (next) void this.#runTurn(hostLane, next);
      return;
    }
    const { threadId } = turn;
    if (!turn.acceptsSteer || turn.isCancelled || !threadId) return;
    for (const request of queue.filter(({ speaker }) => speaker.userId === turn.speaker.userId)) {
      queue.splice(queue.indexOf(request), 1);
      void this.#steer(hostLane, turn, threadId, request);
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

  #ownerNameOf(adapter: T3HostAdapter): string {
    const summary = this.#hosts.getHostSummaries().find((h) => h.id === adapter.id);
    return summary?.ownerName.trim() || adapter.name;
  }

  #followupFor({ adapter, prompt, speaker }: HostTurn): string {
    return adapter.mode === "demo"
      ? prompt
      : buildFollowupPrompt(prompt, this.#ownerNameOf(adapter), speaker.displayName);
  }

  async #steer(
    hostLane: HostLane,
    turn: HostTurn,
    threadId: string,
    request: HostTurn,
  ): Promise<void> {
    turn.steersInFlight += 1;
    try {
      await request.adapter.sendMessage(threadId, this.#followupFor(request), "steer", request.attachments);
      turn.steeredAt = Date.now();
      request.onDelivered(threadId);
      if (request.isSpoken) {
        this.#recorder?.recordTurn({
          id: request.id,
          outcome: "steered",
          steeredInto: turn.id,
          speechToSubmitMs: request.submittedAt - request.speechEndedAt,
          submitToSentMs: turn.steeredAt - request.submittedAt,
          sentToFirstTextMs: null,
          firstTextToAudioMs: null,
          totalMs: turn.steeredAt - request.speechEndedAt,
        });
      }
    } catch {
      turn.acceptsSteer = false;
      hostLane.queue.unshift(request);
      this.#dispatchHostLane(hostLane);
    } finally {
      turn.steersInFlight -= 1;
    }
  }

  async #deliver(turn: HostTurn): Promise<ReadonlySet<string>> {
    const { adapter, prompt } = turn;
    const ownerName = this.#ownerNameOf(adapter);
    const existing = await this.#discoverExistingThreadForHost(adapter, ownerName);
    if (existing) {
      try {
        const snapshot = await this.#readLatest(adapter, existing);
        const followup = this.#followupFor(turn);
        try {
          await adapter.sendMessage(existing, followup, "steer", turn.attachments);
        } catch {
          await adapter.unarchiveThread(existing);
          await adapter.sendMessage(existing, followup, "steer", turn.attachments);
        }
        turn.threadId = existing;
        return new Set(snapshot.messages.map((message) => message.id));
      } catch {
        this.#threadIdByHostId.delete(adapter.id);
      }
    }
    turn.threadId = await adapter.launchThread({
      title: vakhterThreadTitle(ownerName),
      scratch: true,
      message:
        adapter.mode === "demo"
          ? prompt
          : buildInitialPrompt(prompt, this.#status.channelName, ownerName),
      attachments: turn.attachments,
      runtimeMode: "full-access",
      interactionMode: "default",
    });
    this.#threadIdByHostId.set(adapter.id, turn.threadId);
    return new Set();
  }

  async #runTurn(hostLane: HostLane, turn: HostTurn): Promise<void> {
    const { adapter } = turn;
    hostLane.turn = turn;
    let outcome: "answered" | "failed" = "answered";
    try {
      const knownMessageIds = await this.#deliver(turn);
      const threadId = turn.threadId!;
      turn.sentAt = Date.now();
      turn.onDelivered(threadId);
      this.#syncStatus({
        hostId: adapter.id,
        threadId,
        lastCommand: turn.displayCommand,
        lastError: null,
      });
      this.#dispatchHostLane(hostLane);
      await this.#speakReplies(turn, threadId, knownMessageIds);
      turn.acceptsSteer = false;
      turn.isAnswered = true;
      this.#dispatchHostLane(hostLane);
      if (turn.isSpoken) await this.#playback;
    } catch (err) {
      outcome = "failed";
      turn.onFailed(err);
      if (!turn.isCancelled) this.#reportFailure(turn, err);
    }
    if (hostLane.turn === turn) hostLane.turn = null;
    if (turn.isSpoken) this.#recordTurn(turn, outcome);
    if (this.#disposed) return;
    this.#dispatchHostLane(hostLane);
    this.#syncStatus();
    this.#syncKeepalive();
  }

  #reportFailure(turn: HostTurn, err: unknown): void {
    const msg = err instanceof Error ? err.message : String(err);
    process.stderr.write(`[t3-office:vakhter] Command execution failed: ${msg}\n`);
    this.#errorUntil = Date.now() + 3_000;
    this.#syncStatus({ lastError: msg });
    if (turn.isSpoken) void this.#playChimeSafe("error");
    setTimeout(() => {
      if (!this.#disposed && this.#status.phase === "error") this.#syncStatus();
    }, 3_000);
  }

  #recordTurn(turn: HostTurn, outcome: "answered" | "failed"): void {
    const { id, submittedAt, speechEndedAt, sentAt, firstTextAt, firstAudioAt } = turn;
    const elapsed = (from: number | null, to: number | null) =>
      from === null || to === null ? null : to - from;
    const timing = {
      speechToSubmitMs: submittedAt - speechEndedAt,
      submitToSentMs: elapsed(submittedAt, sentAt),
      sentToFirstTextMs: elapsed(sentAt, firstTextAt),
      firstTextToAudioMs: elapsed(firstTextAt, firstAudioAt),
      totalMs: elapsed(speechEndedAt, firstAudioAt),
    };
    process.stdout.write(`[t3-office:vakhter] Turn ${outcome}: ${JSON.stringify(timing)}\n`);
    this.#recorder?.recordTurn({ id, outcome, steeredInto: null, ...timing });
  }

  #readLatest(adapter: T3HostAdapter, threadId: string): Promise<ThreadSnapshot> {
    return adapter.readThreadLatest ? adapter.readThreadLatest(threadId) : adapter.readThread(threadId);
  }

  async #speakReplies(
    turn: HostTurn,
    threadId: string,
    knownMessageIds: ReadonlySet<string>,
  ): Promise<void> {
    const { adapter } = turn;
    const spokenLengthById = new Map<string, number>();
    let lastProgressAt = Date.now();
    let sawActive = false;
    let settledPolls = 0;
    let pollErrors = 0;
    let lastText = "";
    let stableTextPolls = 0;

    while (true) {
      await new Promise((resolve) => setTimeout(resolve, this.#pollIntervalMs));
      if (this.#disposed || turn.isCancelled) return;
      if (Date.now() - Math.max(lastProgressAt, turn.steeredAt) > this.#turnTimeoutMs) {
        this.#interruptThread(adapter);
        throw new Error("Вахтёр не дождался ответа от агента T3 (таймаут).");
      }

      const readStartedAt = Date.now();
      let snapshot: ThreadSnapshot;
      try {
        snapshot = await this.#readLatest(adapter, threadId);
        pollErrors = 0;
      } catch (err) {
        pollErrors += 1;
        if (pollErrors >= MAX_TRANSIENT_POLL_ERRORS) throw err;
        continue;
      }

      const { messages, threadStatus } = snapshot;
      const isTerminal = threadStatus !== null && TERMINAL_THREAD_STATUSES.has(threadStatus);
      sawActive ||= threadStatus !== null && !isTerminal;
      const replies = newAssistantMessages(messages, knownMessageIds);
      const newestText = replies.at(-1)?.text ?? "";
      stableTextPolls = newestText.length > 0 && newestText === lastText ? stableTextPolls + 1 : 1;
      lastText = newestText;
      const isSettled =
        isTerminal || (threadStatus === null && stableTextPolls >= STABLE_NULL_STATUS_POLLS);

      for (const reply of replies) {
        const from = spokenLengthById.get(reply.id) ?? 0;
        const isComplete = isSettled || reply.status === "completed";
        const to = isComplete
          ? reply.text.length
          : from + completeSentencesLength(reply.text.slice(from));
        if (to <= from) continue;
        spokenLengthById.set(reply.id, to);
        lastProgressAt = Date.now();
        this.#speak(turn, reply.text.slice(from, to));
      }

      const awaitsSteeredReply =
        turn.steersInFlight > 0 ||
        readStartedAt < turn.steeredAt ||
        (messages.at(-1)?.role === "user" && Date.now() - turn.steeredAt < STEER_PICKUP_MS);
      if (!isSettled || awaitsSteeredReply) continue;
      if (replies.length > 0) break;
      if (sawActive) {
        settledPolls += 1;
        if (settledPolls >= STABLE_NULL_STATUS_POLLS) break;
      }
    }

    this.#syncStatus({ lastReply: cleanTextForSpeech(lastText) || null });
  }

  #speak(turn: HostTurn, text: string): void {
    const spoken = cleanTextForSpeech(text);
    if (!turn.isSpoken || turn.isCancelled || !this.isConnected() || spoken.length === 0) return;
    turn.firstTextAt ??= Date.now();
    if (turn.speechAbort.signal.aborted) turn.speechAbort = new AbortController();
    this.#enqueueSpeech({
      text: spoken,
      adapter: turn.adapter,
      askerId: turn.speaker.userId,
      abort: turn.speechAbort,
      onStart: () => {
        turn.firstAudioAt ??= Date.now();
      },
    }).catch((err: unknown) => this.#reportSpeechFailure(err));
  }

  #reportSpeechFailure(err: unknown): string {
    const msg = err instanceof Error ? err.message : String(err);
    process.stderr.write(`[t3-office:vakhter] TTS playback failed: ${msg}\n`);
    this.#syncStatus({ lastError: `TTS: ${msg}` });
    void this.#playChimeSafe("error");
    return msg;
  }

  #isObsolete({ abort }: Speech): boolean {
    return abort.signal.aborted || !this.isConnected();
  }

  #enqueueSpeech(speech: Speech): Promise<boolean> {
    const prepared = this.#prepareSpeech(speech);
    prepared.catch(() => undefined);
    const run = this.#playback.then(async () => {
      try {
        await this.#playSpeech(speech, prepared);
        while (this.#isSpeechPostponed && !this.#isObsolete(speech)) {
          await this.#playSpeech(speech, this.#prepareSpeech(speech));
        }
      } catch (err) {
        if (!this.#isObsolete(speech)) throw err;
      } finally {
        this.#currentSpeech = null;
        this.#isSpeechPostponed = false;
      }
      return !this.#isObsolete(speech);
    });
    this.#playback = run.then(
      () => undefined,
      () => undefined,
    );
    return run;
  }

  #cloudVoices(text: string, signal?: AbortSignal) {
    const polly = this.#pollyTts;
    const azure = this.#azureSpeech;
    return [
      polly && {
        name: "Amazon Polly",
        open: () => openPollyTtsPcm48kStereoStream(text, polly, signal),
      },
      azure && {
        name: "Azure Neural",
        open: () => openAzureNeuralTtsPcm48kStereoStream(text, azure, signal),
      },
    ].filter((voice) => voice !== null);
  }

  async synthesizeAgentSpeech(hostId: string, text: string): Promise<Uint8Array> {
    for (const { name, open } of this.#cloudVoices(text)) {
      try {
        const { stream } = await open();
        return await buffer(stream);
      } catch (cloudErr) {
        const msg = cloudErr instanceof Error ? cloudErr.message : String(cloudErr);
        process.stderr.write(`[t3-office:vakhter] ${name} TTS failed for an agent (${msg})\n`);
      }
    }
    const { bytes } = await this.#synthesizeSpeechWithFallback(this.#hosts.getAdapter(hostId), text);
    return decodeToPcm48kStereo(bytes);
  }

  async #prepareSpeech({ adapter, text, abort: { signal } }: Speech): Promise<PreparedSpeech> {
    if (this.#output?.playPcm48kStereoStream) {
      for (const { name, open } of this.#cloudVoices(text, signal)) {
        try {
          const { stream } = await open();
          const buffered = new PassThrough({ highWaterMark: SPEECH_BUFFER_BYTES });
          pipeline(stream, buffered, () => undefined);
          return { kind: "stream", stream: buffered };
        } catch (err) {
          signal.throwIfAborted();
          const msg = err instanceof Error ? err.message : String(err);
          process.stderr.write(`[t3-office:vakhter] ${name} TTS failed (${msg}); trying the next one\n`);
        }
      }
    }
    return { kind: "audio", ...(await this.#synthesizeSpeechWithFallback(adapter, text)) };
  }

  async #playSpeech(speech: Speech, preparing: Promise<PreparedSpeech>): Promise<void> {
    const prepared = await preparing;
    await this.#waitForQuiet(() => this.#isObsolete(speech));
    if (this.#isObsolete(speech)) {
      if (prepared.kind === "stream") prepared.stream.destroy();
      return;
    }
    if (prepared.kind === "stream" && prepared.stream.errored) throw prepared.stream.errored;
    this.#currentSpeech = speech;
    this.#isAudible = true;
    this.#isSpeechPostponed = false;
    this.#speakingUntil = Infinity;
    this.#spokenText = speech.text;
    this.#output?.stopListeningKeepalive?.();
    this.#syncStatus({ lastReply: speech.text });
    try {
      if (prepared.kind === "stream") {
        await this.#output?.playPcm48kStereoStream?.(prepared.stream, speech.onStart);
      } else {
        await this.#output?.playEncodedAudio(prepared.bytes, prepared.mimeType, speech.onStart);
      }
    } finally {
      this.#isAudible = false;
      this.#speakingUntil = Date.now();
      this.#syncStatus();
      this.#syncKeepalive();
    }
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

  #armLaneListenTimer(lane: SpeakerLane): void {
    this.#clearLaneListenTimer(lane);
    if (this.#hasLaneVoiceActivity(lane)) return;
    const { activeTranscript } = lane.hotwords;
    const submitAfterMs = soundsUnfinished(activeTranscript)
      ? Math.max(this.#payloadSubmitTimeoutMs, UNFINISHED_PAYLOAD_SUBMIT_TIMEOUT_MS)
      : this.#payloadSubmitTimeoutMs;
    const waitMs =
      activeTranscript.length > 0
        ? Math.min(this.#listenTimeoutMs, submitAfterMs)
        : this.#listenTimeoutMs;
    lane.listenTimer = setTimeout(
      () => {
        lane.listenTimer = null;
        const flushed = lane.hotwords.forceSubmit();
        if (!flushed || isTrivialFillerPayload(flushed.displayCommand)) {
          this.#syncStatus();
          this.#syncKeepalive();
          if (!flushed) void this.#playChimeSafe("cancel");
          return;
        }
        this.#submitVoiceCommand(
          lane,
          this.#resolveHostForSpeaker(lane.speakerId, lane.speakerName),
          flushed,
        );
      },
      Math.max(0, lane.speechEndedAt + waitMs - Date.now()),
    );
  }

  #clearLaneListenTimer(lane: SpeakerLane): void {
    if (lane.listenTimer) {
      clearTimeout(lane.listenTimer);
      lane.listenTimer = null;
    }
  }

  async #playChimeSafe(kind: "wake" | "ack" | "cancel" | "error"): Promise<void> {
    if (kind === "cancel" && this.#isAnyHumanSpeaking()) return;
    if (kind === "error") await this.#waitForQuiet(() => !this.isConnected());
    try {
      await this.#output?.playChime(kind);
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
