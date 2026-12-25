import { randomUUID } from "node:crypto";
import { buffer } from "node:stream/consumers";
import { PassThrough, pipeline } from "node:stream";
import { createDefaultVakhterStatus, } from "@t3-office/protocol";
import { z } from "zod";
import { TERMINAL_THREAD_STATUSES, newAssistantMessages, readLatest } from "../threadTurn.js";
import { cleanTextForSpeech, computePcm16Rms } from "./audioPcm.js";
import { openAzureNeuralTtsPcm48kStereoStream, } from "./azureSpeech.js";
import { VakhterHotwordAccumulator, findCommandEnding, hasWakeHotword, isBargeInCancel, isEchoOf, isSttHallucination, isTrivialFillerPayload, isVakhterThreadTitle, soundsUnfinished, vakhterThreadTitle, } from "./hotwords.js";
import { transcribeSpeechLocally, transcribeTermsLocally } from "./localStt.js";
import { openFirstVoice, openOfficeVoicePcm48kStereoStream, synthesizeBackupSpeech, } from "./localTts.js";
import { decodeToPcm48kStereo } from "./pcmDecoder.js";
import { openPollyTtsPcm48kStereoStream, warmPollyConnection, } from "./pollyTts.js";
import { completeSentencesLength } from "./sentences.js";
import { VakhterThreads } from "./vakhterThreads.js";
const MIN_UTTERANCE_BYTES = 6_400;
const MIN_UTTERANCE_RMS = 0.007;
const MANUAL_SUBMIT_TIMEOUT_MS = 6_000;
const MAX_COMMAND_AUDIO_BYTES = 30 * 16_000 * 2;
const DEFAULT_LISTEN_TIMEOUT_MS = 10_000;
const DEFAULT_PAYLOAD_SUBMIT_TIMEOUT_MS = 2_000;
const UNFINISHED_PAYLOAD_SUBMIT_TIMEOUT_MS = 4_500;
const CONTINUATION_WINDOW_MS = 4_500;
const STEER_PICKUP_MS = 10_000;
const QUIET_POLL_MS = 30;
const SPEECH_BUFFER_BYTES = 64 * 1024 * 1024;
const SECOND_HEARING_DEADLINE_MS = 3_000;
const DEFAULT_POLL_INTERVAL_MS = 80;
const DEFAULT_QUIET_WINDOW_MS = 650;
const DEFAULT_MAX_WAIT_FOR_QUIET_MS = 30_000;
const DEFAULT_TURN_TIMEOUT_MS = 180_000;
const MAX_TRANSIENT_POLL_ERRORS = 3;
const STABLE_NULL_STATUS_POLLS = 3;
const THREAD_LIST_LIMIT = 100;
const THREAD_GONE = /thread_not_found/;
const THREAD_ALREADY_CLOSED = /thread_not_found|is already archived/;
const ListedThreadSchema = z.union([
    z.object({ threadId: z.string(), title: z.string() }),
    z.object({ id: z.string(), title: z.string() }).transform(({ id, title }) => ({ threadId: id, title })),
]);
const ThreadListSchema = z.object({ threads: z.array(ListedThreadSchema) });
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
function bufferSpeech(speech) {
    const buffered = new PassThrough({ highWaterMark: SPEECH_BUFFER_BYTES });
    return { kind: "stream", stream: pipeline(speech, buffered, () => undefined) };
}
function buildOwnerGuardLine(ownerName) {
    return [
        `Твой владелец: ${ownerName}.`,
        `Ты слышишь и учитываешь реплики всех участников звонка (в транскрипте стоят теги [Имя]: ...), но финальное слово и приоритет при любых спорных, опасных или приватных командах всегда за ${ownerName}.`,
    ].join("\n");
}
const commandHeader = "Запрос из голосового звонка:";
const secondHearingLabel = "(Та же речь, услышанная вторым распознавателем. В обеих расшифровках бывают ошибки, особенно в терминах: сопоставь их и восстанови смысл, об ошибках распознавания не говори.)";
function buildInitialPrompt(commandPrompt, channelName, ownerName) {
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
function buildFollowupPrompt(commandPrompt, ownerName, initiatorName) {
    const header = initiatorName
        ? `[Владелец: ${ownerName} | Инициатор: ${initiatorName} — приоритет за ${ownerName}]`
        : `[Владелец: ${ownerName}]`;
    return `${header}\n${commandPrompt}`;
}
export class VakhterSession {
    #hosts;
    #preferredHostId;
    #allowedUserIds;
    #listenTimeoutMs;
    #payloadSubmitTimeoutMs;
    #pollIntervalMs;
    #turnTimeoutMs;
    #quietWindowMs;
    #maxWaitForQuietMs;
    #transcribeSpeech;
    #transcribeTerms;
    #fallbackSynthesizeSpeech;
    #pollyTts;
    #azureSpeech;
    #recorder;
    #isAgentVoice;
    #onStatusChange;
    #speakerLanes = new Map();
    #hostLanes = new Map();
    #threads;
    #output = null;
    #status;
    #playback = Promise.resolve();
    #currentSpeech = null;
    #isAudible = false;
    #lastHumanSpeechEndedAt = 0;
    #speakingUntil = 0;
    #spokenText = "";
    #isSpeechPostponed = false;
    #errorUntil = 0;
    #disposed = false;
    constructor(options) {
        this.#hosts = options.hosts;
        this.#threads = new VakhterThreads(options.threadsFile ?? null);
        this.#preferredHostId = options.preferredHostId ?? null;
        this.#allowedUserIds =
            options.allowedUserIds && options.allowedUserIds.length > 0
                ? new Set(options.allowedUserIds)
                : null;
        this.#listenTimeoutMs = options.listenTimeoutMs ?? DEFAULT_LISTEN_TIMEOUT_MS;
        this.#payloadSubmitTimeoutMs =
            options.payloadSubmitTimeoutMs ?? DEFAULT_PAYLOAD_SUBMIT_TIMEOUT_MS;
        this.#pollIntervalMs = options.pollIntervalMs ?? DEFAULT_POLL_INTERVAL_MS;
        this.#turnTimeoutMs = options.turnTimeoutMs ?? DEFAULT_TURN_TIMEOUT_MS;
        this.#quietWindowMs = options.quietWindowMs ?? DEFAULT_QUIET_WINDOW_MS;
        this.#maxWaitForQuietMs = options.maxWaitForQuietMs ?? DEFAULT_MAX_WAIT_FOR_QUIET_MS;
        this.#transcribeSpeech = options.transcribeSpeech ?? transcribeSpeechLocally;
        this.#transcribeTerms = options.transcribeTerms ?? transcribeTermsLocally;
        this.#fallbackSynthesizeSpeech =
            options.fallbackSynthesizeSpeech ?? synthesizeBackupSpeech;
        this.#pollyTts = options.pollyTts ?? null;
        this.#azureSpeech = options.azureSpeech ?? null;
        this.#recorder = options.recorder ?? null;
        this.#isAgentVoice = options.isAgentVoice ?? (() => false);
        this.#onStatusChange = options.onStatusChange;
        this.#status = createDefaultVakhterStatus(options.enabled);
    }
    getStatus() {
        const threadsByHost = this.#buildThreadsByHostMap();
        const firstEntry = Object.entries(threadsByHost)[0];
        return {
            ...this.#status,
            hostId: this.#status.hostId ?? firstEntry?.[0] ?? null,
            threadId: this.#status.threadId ?? firstEntry?.[1] ?? null,
            threadsByHost,
        };
    }
    isConnected() {
        return !this.#disposed && this.#status.connected && this.#output !== null;
    }
    isSpeaking() {
        return this.#isAudible;
    }
    async speakText(rawText) {
        if (!this.isConnected())
            return { ok: false, reason: "not_in_call" };
        const spokenText = cleanTextForSpeech(rawText);
        if (spokenText.length === 0)
            return { ok: false, reason: "empty_text" };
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
        }
        catch (ttsErr) {
            return { ok: false, reason: "tts_error", error: this.#reportSpeechFailure(ttsErr) };
        }
    }
    getVakhterThreads() {
        const byHost = new Map();
        const summaries = this.#hosts.getHostSummaries();
        const ownerByHost = new Map(summaries.map((s) => [s.id, s.ownerName?.trim() || s.name]));
        for (const [hostId, threadId] of this.#threads.entries()) {
            const ownerName = ownerByHost.get(hostId);
            if (ownerName)
                byHost.set(hostId, { hostId, threadId, ownerName });
        }
        const rawThreads = this.#hosts.getAllRawThreads?.() ?? [];
        for (const t of rawThreads) {
            if (!isVakhterThreadTitle(t.title))
                continue;
            if (byHost.has(t.hostId))
                continue;
            const ownerName = ownerByHost.get(t.hostId) ?? t.hostId;
            byHost.set(t.hostId, { hostId: t.hostId, threadId: t.id, ownerName });
        }
        return Array.from(byHost.values());
    }
    #buildThreadsByHostMap() {
        const out = {};
        for (const ref of this.getVakhterThreads()) {
            out[ref.hostId] = ref.threadId;
        }
        return out;
    }
    chatMessages(hostId, threadId, messages) {
        const isTracked = this.#threads.get(hostId) === threadId ||
            this.getVakhterThreads().some((t) => t.hostId === hostId && t.threadId === threadId);
        if (!isTracked)
            return messages;
        return messages.map((message) => {
            if (message.role !== "user")
                return message;
            const { text } = message;
            if (text.startsWith(VAKHTER_SYSTEM_INSTRUCTIONS)) {
                const marker = `\n${commandHeader}\n`;
                const index = text.indexOf(marker);
                if (index >= 0)
                    return { ...message, text: text.slice(index + marker.length) };
            }
            return { ...message, text: text.replace(/^\[Владелец: .*\]\n/, "") };
        });
    }
    getActiveSpeaker(hostId) {
        const lanes = hostId ? [this.#hostLanes.get(hostId)] : [...this.#hostLanes.values()];
        return lanes.find((lane) => lane?.turn)?.turn?.speaker ?? null;
    }
    #getOrCreateSpeakerLane(speakerId, speakerName) {
        let lane = this.#speakerLanes.get(speakerId);
        if (!lane) {
            lane = {
                speakerId,
                speakerName,
                hotwords: new VakhterHotwordAccumulator(),
                queue: [],
                commandAudio: [],
                secondHearing: null,
                draining: false,
                speaking: false,
                buffering: false,
                speechEndedAt: 0,
                submittedAt: 0,
                listenTimer: null,
                pendingManualSubmit: false,
            };
            this.#speakerLanes.set(speakerId, lane);
        }
        else if (speakerName) {
            lane.speakerName = speakerName;
        }
        return lane;
    }
    #getOrCreateHostLane(hostId) {
        let lane = this.#hostLanes.get(hostId);
        if (!lane) {
            lane = { queue: [], turn: null };
            this.#hostLanes.set(hostId, lane);
        }
        return lane;
    }
    #hasLaneVoiceActivity(lane) {
        return lane.buffering || lane.draining || lane.queue.length > 0;
    }
    #anyListeningOrThinking() {
        for (const lane of this.#speakerLanes.values()) {
            if (lane.hotwords.isListening)
                return true;
        }
        for (const hostLane of this.#hostLanes.values()) {
            if (hostLane.turn?.acceptsSteer)
                return true;
        }
        return false;
    }
    #computeAggregatePhase() {
        if (!this.#status.connected)
            return "offline";
        for (const lane of this.#speakerLanes.values()) {
            if (lane.hotwords.isListening)
                return "listening";
        }
        if (this.#isAudible)
            return "speaking";
        for (const hostLane of this.#hostLanes.values()) {
            if (hostLane.turn)
                return "thinking";
        }
        if (Date.now() < this.#errorUntil)
            return "error";
        return "idle";
    }
    #computeActiveTranscript() {
        const parts = [];
        for (const lane of this.#speakerLanes.values()) {
            if (!lane.hotwords.isListening)
                continue;
            const t = lane.hotwords.activeTranscript;
            if (t.length > 0) {
                parts.push(t);
            }
        }
        return parts.join(" | ");
    }
    #computeActiveSpeakers() {
        const names = [];
        for (const lane of this.#speakerLanes.values()) {
            if (lane.speaking)
                names.push(lane.speakerName);
        }
        return names;
    }
    #syncKeepalive() {
        if (!this.#output)
            return;
        if (this.#isAudible) {
            this.#output.stopListeningKeepalive?.();
            return;
        }
        if (this.#anyListeningOrThinking()) {
            this.#output.startListeningKeepalive?.();
        }
        else {
            this.#output.stopListeningKeepalive?.();
        }
    }
    #syncStatus(extra) {
        this.#updateStatus({
            phase: this.#computeAggregatePhase(),
            activeSpeakers: this.#computeActiveSpeakers(),
            activeTranscript: this.#computeActiveTranscript(),
            threadsByHost: this.#buildThreadsByHostMap(),
            ...extra,
        });
    }
    async toggleManualListening(speakerId, speakerName, flushUserAudio) {
        if (this.#disposed || !this.#status.connected)
            return "unavailable";
        if (this.#allowedUserIds && !this.#allowedUserIds.has(speakerId)) {
            return "unavailable";
        }
        const targetAdapter = this.#resolveHostForSpeaker(speakerId, speakerName);
        if (!targetAdapter)
            return "unavailable";
        const lane = this.#getOrCreateSpeakerLane(speakerId, speakerName);
        if (!lane.hotwords.isListening) {
            lane.pendingManualSubmit = false;
            this.#startCommand(lane);
            lane.speechEndedAt = Date.now();
            this.#interruptSpeech(speakerId);
            this.#warmSpeech();
            this.#armLaneListenTimer(lane);
            this.#syncStatus({
                hostId: targetAdapter.id,
                threadId: this.#threads.get(targetAdapter.id) ?? null,
                lastError: null,
            });
            void this.#playChimeSafe("wake").then(() => this.#syncKeepalive());
            return "started";
        }
        this.#clearLaneListenTimer(lane);
        lane.pendingManualSubmit = true;
        flushUserAudio?.();
        const waitDeadline = Date.now() + MANUAL_SUBMIT_TIMEOUT_MS;
        while (!this.#disposed &&
            lane.pendingManualSubmit &&
            (lane.draining || lane.queue.length > 0) &&
            Date.now() < waitDeadline) {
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
    attachChannel(options) {
        this.#clearAllSpeakerLanes();
        this.#lastHumanSpeechEndedAt = 0;
        this.#output = options.output;
        this.#warmSpeech(true);
        const resolvedHost = this.#resolveFirstAvailableHost();
        const resolvedThreadId = resolvedHost
            ? (this.#threads.get(resolvedHost.id) ?? null)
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
    setRecording(recording) {
        this.#updateStatus({ recording });
    }
    updateChannelName(channelName) {
        if (!this.#status.connected || this.#status.channelName === channelName)
            return;
        this.#updateStatus({ channelName });
    }
    #clearAllSpeakerLanes() {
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
    async #retireThread({ hostId, threadId }) {
        try {
            await this.#hosts.getAdapter(hostId)?.archiveThread(threadId);
        }
        catch (err) {
            if (!THREAD_ALREADY_CLOSED.test(String(err)))
                throw err;
        }
        this.#threads.delete(hostId);
    }
    detachChannel() {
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
    async resetThread() {
        this.#clearAllSpeakerLanes();
        for (const hostLane of this.#hostLanes.values()) {
            this.#cancelTurns(hostLane, () => true);
        }
        this.#silenceSpeech();
        const retirements = await Promise.allSettled(this.getVakhterThreads().map((thread) => this.#retireThread(thread)));
        this.#updateStatus({
            threadId: null,
            threadsByHost: this.#buildThreadsByHostMap(),
            activeTranscript: "",
            lastCommand: null,
            lastReply: null,
            lastError: null,
            phase: this.#status.connected ? "idle" : "offline",
        });
        const failed = retirements.find((retirement) => retirement.status === "rejected");
        if (failed)
            throw failed.reason;
    }
    async sendTextCommand(senderName, text, senderUserId = "", attachments = []) {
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
        const threadId = await new Promise((onDelivered, onFailed) => {
            this.#enqueueHostTurn({
                adapter,
                prompt: Promise.resolve(`[${senderName}]: ${trimmed}`),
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
    dispose() {
        this.#disposed = true;
        this.detachChannel();
    }
    setAudioBuffering(speakerId, speakerName, buffering) {
        if (!this.#status.connected)
            return;
        if (this.#allowedUserIds && !this.#allowedUserIds.has(speakerId))
            return;
        const lane = this.#getOrCreateSpeakerLane(speakerId, speakerName);
        if (lane.buffering && !buffering)
            this.#lastHumanSpeechEndedAt = Date.now();
        lane.buffering = buffering;
        if (buffering) {
            if (lane.hotwords.isListening) {
                this.#clearLaneListenTimer(lane);
            }
        }
        else if (lane.hotwords.isListening && !this.#hasLaneVoiceActivity(lane)) {
            this.#armLaneListenTimer(lane);
        }
    }
    setSpeakerActive(speakerId, speakerName, active) {
        if (!this.#status.connected)
            return;
        if (this.#allowedUserIds && !this.#allowedUserIds.has(speakerId))
            return;
        const lane = this.#getOrCreateSpeakerLane(speakerId, speakerName);
        if (lane.speaking && !active)
            this.#lastHumanSpeechEndedAt = Date.now();
        lane.speaking = active;
        this.#updateStatus({
            activeSpeakers: this.#computeActiveSpeakers(),
        });
    }
    async probeEarlyBargeIn(speakerId, speakerName, pcm16) {
        if (this.#allowedUserIds && !this.#allowedUserIds.has(speakerId))
            return false;
        if (pcm16.byteLength < MIN_UTTERANCE_BYTES || computePcm16Rms(pcm16) < MIN_UTTERANCE_RMS) {
            return false;
        }
        const text = await this.#transcribeSpeech(pcm16).catch(() => "");
        const isAddressed = hasWakeHotword(text) || isBargeInCancel(text);
        if (!this.#isAudible || !isAddressed || isEchoOf(text, this.#spokenText))
            return false;
        process.stdout.write(`[t3-office:vakhter] Early barge-in (${speakerName})\n`);
        this.#postponeSpeech();
        return true;
    }
    enqueueUtterance(utterance) {
        if (this.#disposed || !this.#status.connected)
            return;
        if (this.#allowedUserIds && !this.#allowedUserIds.has(utterance.speakerId))
            return;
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
    async #drainSpeakerQueue(lane) {
        if (lane.draining)
            return;
        lane.draining = true;
        try {
            while (!this.#disposed && this.#status.connected && lane.queue.length > 0) {
                const next = lane.queue.shift();
                await this.#processSpeakerUtterance(lane, next);
            }
        }
        finally {
            lane.draining = false;
            if (!this.#disposed &&
                this.#status.connected &&
                lane.hotwords.isListening &&
                !this.#hasLaneVoiceActivity(lane) &&
                !lane.listenTimer) {
                this.#armLaneListenTimer(lane);
            }
        }
    }
    #tryBargeInInterrupt(speakerId, speakerName) {
        const adapter = this.#resolveHostForSpeaker(speakerId, speakerName);
        const hostLane = adapter ? this.#hostLanes.get(adapter.id) : null;
        const speech = this.#currentSpeech;
        if (!hostLane?.turn && !speech)
            return false;
        if (hostLane?.turn && adapter) {
            const { turn } = hostLane;
            const isTurnAudible = !speech || speech.abort === turn.speechAbort;
            this.#cancelTurns(hostLane, ({ id, speaker }) => speaker.userId === speakerId || (id === turn.id && isTurnAudible));
            if (turn.isCancelled && !turn.isAnswered)
                this.#interruptThread(adapter);
        }
        this.#silenceSpeech();
        this.#syncStatus();
        this.#syncKeepalive();
        void this.#playChimeSafe("cancel");
        return true;
    }
    #cancelTurns(hostLane, shouldCancel) {
        if (hostLane.turn && shouldCancel(hostLane.turn)) {
            hostLane.turn.isCancelled = true;
            hostLane.turn.speechAbort.abort();
        }
        for (const turn of hostLane.queue.filter(shouldCancel)) {
            hostLane.queue.splice(hostLane.queue.indexOf(turn), 1);
            turn.onFailed(new Error("Запрос отменён."));
        }
    }
    #interruptThread(adapter) {
        const threadId = this.#threads.get(adapter.id);
        if (threadId && adapter.callMcpTool) {
            void adapter.callMcpTool("t3_thread_interrupt", { threadId }).catch(() => undefined);
        }
    }
    #interruptSpeech(speakerId) {
        if (this.#currentSpeech?.askerId === speakerId) {
            this.#silenceSpeech();
        }
        else {
            this.#postponeSpeech();
        }
    }
    #silenceSpeech() {
        this.#currentSpeech?.abort.abort();
        this.#stopPlayback();
    }
    #postponeSpeech() {
        if (this.#isAudible)
            this.#isSpeechPostponed = true;
        this.#stopPlayback();
    }
    #stopPlayback() {
        this.#isAudible = false;
        this.#output?.stopPlayback?.();
    }
    #warmSpeech(force = false) {
        if (this.#pollyTts)
            warmPollyConnection(this.#pollyTts, force);
    }
    #isAnyHumanSpeaking() {
        return [...this.#speakerLanes.values()].some((lane) => lane.speaking || lane.buffering || lane.hotwords.isListening);
    }
    async #waitForQuiet(isObsolete) {
        const deadline = Date.now() + this.#maxWaitForQuietMs;
        const isQuiet = () => !this.#isAnyHumanSpeaking() &&
            ![...this.#speakerLanes.values()].some((lane) => this.#hasLaneVoiceActivity(lane)) &&
            Date.now() - this.#lastHumanSpeechEndedAt >= this.#quietWindowMs;
        while (!isQuiet() && !isObsolete() && Date.now() < deadline) {
            await new Promise((resolve) => setTimeout(resolve, QUIET_POLL_MS));
        }
    }
    async #processSpeakerUtterance(lane, utterance) {
        const { phase } = this.#status;
        const sttStartedAt = Date.now();
        let text = null;
        let decision;
        try {
            text = (await this.#transcribeSpeech(utterance.pcm16)).trim();
            decision = await this.#handleTranscript(lane, utterance, text);
        }
        catch (err) {
            this.#updateStatus({ lastError: err instanceof Error ? err.message : String(err) });
            if (lane.hotwords.isListening)
                void this.#playChimeSafe("error");
            decision = { outcome: "stt_failed", turnId: null };
        }
        const endpointMs = sttStartedAt - utterance.speechEndedAt;
        const sttMs = Date.now() - sttStartedAt;
        process.stdout.write(`[t3-office:vakhter] Utterance ${decision.outcome} while ${phase}: endpoint=${endpointMs}ms stt=${sttMs}ms\n`);
        this.#recorder?.recordUtterance(utterance, { ...decision, text, phase, endpointMs, sttMs });
    }
    async #handleTranscript(lane, utterance, text) {
        const without = (outcome) => ({ outcome, turnId: null });
        const { speakerId, speakerName, startedAt, speechEndedAt } = utterance;
        if (this.#disposed || !this.#status.connected)
            return without("disconnected");
        if (text.length === 0)
            return without("stt_empty");
        if (isSttHallucination(text))
            return without("stt_noise");
        if (startedAt <= this.#speakingUntil && isEchoOf(text, this.#spokenText))
            return without("echo");
        if (this.#isAgentVoice(startedAt, text))
            return without("echo");
        if (!lane.hotwords.isListening &&
            isBargeInCancel(text) &&
            this.#tryBargeInInterrupt(speakerId, speakerName)) {
            return without("cancel");
        }
        const continuesCommand = this.#continuesSubmittedCommand(lane, utterance, text);
        if (continuesCommand)
            this.#startCommand(lane);
        const ending = findCommandEnding(text);
        if (lane.hotwords.isListening && !ending && hasWakeHotword(text))
            this.#signalListening();
        const wholeCommand = ending === "cancel" ? null : await this.#transcribeWholeCommand(lane, utterance.pcm16);
        if (this.#disposed || !this.#status.connected)
            return without("disconnected");
        const transition = lane.hotwords.ingest({
            speakerId,
            speakerName,
            text,
            wholeCommand,
            timestamp: startedAt,
        });
        if (transition.action !== "ignore")
            lane.speechEndedAt = speechEndedAt;
        if (transition.action === "submit" || lane.hotwords.activeTranscript)
            this.#hearAgain(lane);
        switch (transition.action) {
            case "ignore":
                return without("ignore");
            case "wake": {
                this.#interruptSpeech(speakerId);
                const adapter = this.#resolveHostForSpeaker(speakerId, speakerName);
                this.#syncStatus({
                    ...(adapter && {
                        hostId: adapter.id,
                        threadId: this.#threads.get(adapter.id) ?? null,
                    }),
                    lastError: null,
                });
                this.#signalListening();
                return without("wake");
            }
            case "recall":
                return without("recall");
            case "append":
                this.#syncStatus({ lastError: null });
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
    #startCommand(lane) {
        lane.hotwords.startListening();
        lane.commandAudio = [];
    }
    async #transcribeWholeCommand(lane, pcm16) {
        lane.commandAudio = lane.hotwords.isListening ? [...lane.commandAudio, pcm16] : [pcm16];
        const audio = Buffer.concat(lane.commandAudio);
        if (lane.commandAudio.length === 1 || audio.byteLength > MAX_COMMAND_AUDIO_BYTES)
            return null;
        return (await this.#transcribeSpeech(audio)).trim() || null;
    }
    #hearAgain(lane) {
        lane.secondHearing?.abort.abort();
        const audio = Buffer.concat(lane.commandAudio);
        if (audio.byteLength > MAX_COMMAND_AUDIO_BYTES) {
            lane.secondHearing = null;
            return;
        }
        const abort = new AbortController();
        const text = this.#transcribeTerms(audio, abort.signal).catch((err) => {
            if (!abort.signal.aborted) {
                process.stderr.write(`[t3-office:vakhter] Second hearing failed (${String(err)})\n`);
            }
            return "";
        });
        lane.secondHearing = { abort, text };
    }
    async #addSecondHearing(prompt, hearing) {
        if (!hearing)
            return prompt;
        const giveUp = new Promise((resolve) => setTimeout(() => {
            hearing.abort.abort();
            resolve("");
        }, SECOND_HEARING_DEADLINE_MS));
        const text = (await Promise.race([hearing.text, giveUp])).trim();
        return text ? `${prompt}\n${secondHearingLabel} ${text}` : prompt;
    }
    #continuesSubmittedCommand(lane, utterance, text) {
        if (lane.hotwords.isListening || hasWakeHotword(text) || !text.includes(" "))
            return false;
        if (utterance.startedAt - lane.submittedAt >= CONTINUATION_WINDOW_MS)
            return false;
        return [...this.#hostLanes.values()].some(({ turn }) => turn?.speaker.userId === lane.speakerId);
    }
    #signalListening() {
        this.#warmSpeech();
        void this.#playChimeSafe("wake").then(() => this.#syncKeepalive());
    }
    #submitVoiceCommand(lane, adapter, command) {
        if (!adapter) {
            this.#syncStatus({ lastError: "No connected T3 Code host available for Вахтёр." });
            this.#syncKeepalive();
            void this.#playChimeSafe("error");
            return null;
        }
        lane.submittedAt = Date.now();
        const { secondHearing } = lane;
        lane.secondHearing = null;
        void this.#playChimeSafe("ack").then(() => this.#syncKeepalive());
        return this.#enqueueHostTurn({
            adapter,
            prompt: this.#addSecondHearing(command.prompt, secondHearing),
            attachments: [],
            displayCommand: command.displayCommand,
            speaker: { userId: lane.speakerId, displayName: lane.speakerName },
            isSpoken: true,
            speechEndedAt: lane.speechEndedAt,
            onDelivered: () => undefined,
            onFailed: () => undefined,
        });
    }
    #enqueueHostTurn(request) {
        const { adapter } = request;
        if (request.isSpoken)
            this.#warmSpeech();
        const turn = {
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
                threadId: this.#threads.get(adapter.id) ?? this.#status.threadId,
                lastCommand: turn.displayCommand,
                lastError: null,
            });
        }
        return turn.id;
    }
    #dispatchHostLane(hostLane) {
        const { turn, queue } = hostLane;
        if (!turn || turn.isAnswered) {
            const next = queue.shift();
            if (next)
                void this.#runTurn(hostLane, next);
            return;
        }
        const { threadId } = turn;
        if (!turn.acceptsSteer || turn.isCancelled || !threadId)
            return;
        for (const request of queue.filter(({ speaker }) => speaker.userId === turn.speaker.userId)) {
            queue.splice(queue.indexOf(request), 1);
            void this.#steer(hostLane, turn, threadId, request);
        }
    }
    async #findThread(adapter, ownerName) {
        const bound = this.#threads.get(adapter.id);
        if (bound)
            return bound;
        if (!adapter.callMcpTool)
            return null;
        const { threads } = ThreadListSchema.parse(await adapter.callMcpTool("t3_thread_list", {
            allProjects: true,
            titleContains: "Вахтёр",
            limit: THREAD_LIST_LIMIT,
        }));
        const canonicalTitle = vakhterThreadTitle(ownerName);
        const found = threads.find(({ title }) => title.trim() === canonicalTitle) ??
            threads.find(({ title }) => isVakhterThreadTitle(title));
        if (!found)
            return null;
        this.#threads.set(adapter.id, found.threadId);
        return found.threadId;
    }
    #ownerNameOf(adapter) {
        const summary = this.#hosts.getHostSummaries().find((h) => h.id === adapter.id);
        return summary?.ownerName.trim() || adapter.name;
    }
    async #followupFor({ adapter, prompt: heardPrompt, speaker }) {
        const prompt = await heardPrompt;
        return adapter.mode === "demo"
            ? prompt
            : buildFollowupPrompt(prompt, this.#ownerNameOf(adapter), speaker.displayName);
    }
    async #steer(hostLane, turn, threadId, request) {
        turn.steersInFlight += 1;
        try {
            await request.adapter.sendMessage(threadId, await this.#followupFor(request), "steer", request.attachments);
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
        }
        catch {
            turn.acceptsSteer = false;
            hostLane.queue.unshift(request);
            this.#dispatchHostLane(hostLane);
        }
        finally {
            turn.steersInFlight -= 1;
        }
    }
    async #sendReopening(turn, threadId) {
        const { adapter, attachments } = turn;
        const followup = await this.#followupFor(turn);
        try {
            await adapter.sendMessage(threadId, followup, "steer", attachments);
        }
        catch (err) {
            const isReopened = await adapter.unarchiveThread(threadId).then(() => true, () => false);
            if (!isReopened)
                throw err;
            await adapter.sendMessage(threadId, followup, "steer", attachments);
        }
    }
    async #deliver(turn) {
        const { adapter } = turn;
        const ownerName = this.#ownerNameOf(adapter);
        const existing = await this.#findThread(adapter, ownerName);
        if (existing) {
            try {
                const snapshot = await readLatest(adapter, existing);
                await this.#sendReopening(turn, existing);
                turn.threadId = existing;
                return new Set(snapshot.messages.map((message) => message.id));
            }
            catch (err) {
                if (!THREAD_GONE.test(String(err)))
                    throw err;
                this.#threads.delete(adapter.id);
                return this.#deliver(turn);
            }
        }
        const prompt = await turn.prompt;
        turn.threadId = await adapter.launchThread({
            title: vakhterThreadTitle(ownerName),
            scratch: true,
            message: adapter.mode === "demo"
                ? prompt
                : buildInitialPrompt(prompt, this.#status.channelName, ownerName),
            attachments: turn.attachments,
            runtimeMode: "full-access",
            interactionMode: "default",
        });
        this.#threads.set(adapter.id, turn.threadId);
        return new Set();
    }
    async #runTurn(hostLane, turn) {
        const { adapter } = turn;
        hostLane.turn = turn;
        let outcome = "answered";
        try {
            const knownMessageIds = await this.#deliver(turn);
            const threadId = turn.threadId;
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
            if (turn.isSpoken)
                await this.#playback;
        }
        catch (err) {
            outcome = "failed";
            turn.onFailed(err);
            if (!turn.isCancelled)
                this.#reportFailure(turn, err);
        }
        if (hostLane.turn === turn)
            hostLane.turn = null;
        if (turn.isSpoken)
            this.#recordTurn(turn, outcome);
        if (this.#disposed)
            return;
        this.#dispatchHostLane(hostLane);
        this.#syncStatus();
        this.#syncKeepalive();
    }
    #reportFailure(turn, err) {
        const msg = err instanceof Error ? err.message : String(err);
        process.stderr.write(`[t3-office:vakhter] Command execution failed: ${msg}\n`);
        this.#errorUntil = Date.now() + 3_000;
        this.#syncStatus({ lastError: msg });
        if (turn.isSpoken)
            void this.#playChimeSafe("error");
        setTimeout(() => {
            if (!this.#disposed && this.#status.phase === "error")
                this.#syncStatus();
        }, 3_000);
    }
    #recordTurn(turn, outcome) {
        const { id, submittedAt, speechEndedAt, sentAt, firstTextAt, firstAudioAt } = turn;
        const elapsed = (from, to) => from === null || to === null ? null : to - from;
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
    async #speakReplies(turn, threadId, knownMessageIds) {
        const { adapter } = turn;
        const spokenLengthById = new Map();
        let lastProgressAt = Date.now();
        let sawActive = false;
        let settledPolls = 0;
        let pollErrors = 0;
        let lastText = "";
        let stableTextPolls = 0;
        while (true) {
            await new Promise((resolve) => setTimeout(resolve, this.#pollIntervalMs));
            if (this.#disposed || turn.isCancelled)
                return;
            if (Date.now() - Math.max(lastProgressAt, turn.steeredAt) > this.#turnTimeoutMs) {
                this.#interruptThread(adapter);
                throw new Error("Вахтёр не дождался ответа от агента T3 (таймаут).");
            }
            const readStartedAt = Date.now();
            let snapshot;
            try {
                snapshot = await readLatest(adapter, threadId);
                pollErrors = 0;
            }
            catch (err) {
                pollErrors += 1;
                if (pollErrors >= MAX_TRANSIENT_POLL_ERRORS)
                    throw err;
                continue;
            }
            const { messages, threadStatus } = snapshot;
            const isTerminal = threadStatus !== null && TERMINAL_THREAD_STATUSES.has(threadStatus);
            sawActive ||= threadStatus !== null && !isTerminal;
            const replies = newAssistantMessages(messages, knownMessageIds);
            const newestText = replies.at(-1)?.text ?? "";
            stableTextPolls = newestText.length > 0 && newestText === lastText ? stableTextPolls + 1 : 1;
            lastText = newestText;
            const isSettled = isTerminal || (threadStatus === null && stableTextPolls >= STABLE_NULL_STATUS_POLLS);
            for (const reply of replies) {
                const from = spokenLengthById.get(reply.id) ?? 0;
                const isComplete = isSettled || reply.status === "completed";
                const to = isComplete
                    ? reply.text.length
                    : from + completeSentencesLength(reply.text.slice(from));
                if (to <= from)
                    continue;
                spokenLengthById.set(reply.id, to);
                lastProgressAt = Date.now();
                this.#speak(turn, reply.text.slice(from, to));
            }
            const awaitsSteeredReply = turn.steersInFlight > 0 ||
                readStartedAt < turn.steeredAt ||
                (messages.at(-1)?.role === "user" && Date.now() - turn.steeredAt < STEER_PICKUP_MS);
            if (!isSettled || awaitsSteeredReply)
                continue;
            if (replies.length > 0)
                break;
            if (sawActive) {
                settledPolls += 1;
                if (settledPolls >= STABLE_NULL_STATUS_POLLS)
                    break;
            }
        }
        this.#syncStatus({ lastReply: cleanTextForSpeech(lastText) || null });
    }
    #speak(turn, text) {
        const spoken = cleanTextForSpeech(text);
        if (!turn.isSpoken || turn.isCancelled || !this.isConnected() || spoken.length === 0)
            return;
        turn.firstTextAt ??= Date.now();
        if (turn.speechAbort.signal.aborted)
            turn.speechAbort = new AbortController();
        this.#enqueueSpeech({
            text: spoken,
            adapter: turn.adapter,
            askerId: turn.speaker.userId,
            abort: turn.speechAbort,
            onStart: () => {
                turn.firstAudioAt ??= Date.now();
            },
        }).catch((err) => this.#reportSpeechFailure(err));
    }
    #reportSpeechFailure(err) {
        const msg = err instanceof Error ? err.message : String(err);
        process.stderr.write(`[t3-office:vakhter] TTS playback failed: ${msg}\n`);
        this.#syncStatus({ lastError: `TTS: ${msg}` });
        void this.#playChimeSafe("error");
        return msg;
    }
    #isObsolete({ abort }) {
        return abort.signal.aborted || !this.isConnected();
    }
    #enqueueSpeech(speech) {
        const prepared = this.#prepareSpeech(speech, this.#playback);
        prepared.catch(() => undefined);
        const run = this.#playback.then(async () => {
            try {
                await this.#playSpeech(speech, prepared);
                while (this.#isSpeechPostponed && !this.#isObsolete(speech)) {
                    await this.#playSpeech(speech, this.#prepareSpeech(speech));
                }
            }
            catch (err) {
                if (!this.#isObsolete(speech))
                    throw err;
            }
            finally {
                this.#currentSpeech = null;
                this.#isSpeechPostponed = false;
            }
            return !this.#isObsolete(speech);
        });
        this.#playback = run.then(() => undefined, () => undefined);
        return run;
    }
    #cloudVoices(text, signal) {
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
    async synthesizeAgentSpeech(hostId, text) {
        const prepared = await this.#openVoice(this.#hosts.getAdapter(hostId), text, new AbortController().signal);
        return prepared.kind === "stream" ? buffer(prepared.stream) : decodeToPcm48kStereo(prepared.bytes);
    }
    async #prepareSpeech({ adapter, text, abort: { signal } }, turnToSpeak) {
        return this.#output?.playPcm48kStereoStream
            ? this.#openVoice(adapter, text, signal, turnToSpeak)
            : { kind: "audio", ...(await this.#synthesizeSpeechWithFallback(adapter, text)) };
    }
    #openVoice(adapter, text, signal, turnToSpeak) {
        return openFirstVoice(async (mainSignal) => bufferSpeech(await openOfficeVoicePcm48kStereoStream(text, mainSignal)), (backupSignal) => this.#openBackupVoice(adapter, text, backupSignal), signal, turnToSpeak);
    }
    async #openBackupVoice(adapter, text, signal) {
        for (const { name, open } of this.#cloudVoices(text, signal)) {
            try {
                return bufferSpeech((await open()).stream);
            }
            catch (err) {
                signal.throwIfAborted();
                const msg = err instanceof Error ? err.message : String(err);
                process.stderr.write(`[t3-office:vakhter] ${name} TTS failed (${msg}); trying the next one\n`);
            }
        }
        return { kind: "audio", ...(await this.#synthesizeSpeechWithFallback(adapter, text)) };
    }
    async #playSpeech(speech, preparing) {
        const prepared = await preparing;
        await this.#waitForQuiet(() => this.#isObsolete(speech));
        if (this.#isObsolete(speech)) {
            if (prepared.kind === "stream")
                prepared.stream.destroy();
            return;
        }
        if (prepared.kind === "stream" && prepared.stream.errored)
            throw prepared.stream.errored;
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
            }
            else {
                await this.#output?.playEncodedAudio(prepared.bytes, prepared.mimeType, speech.onStart);
            }
        }
        finally {
            this.#isAudible = false;
            this.#speakingUntil = Date.now();
            this.#syncStatus();
            this.#syncKeepalive();
        }
    }
    async #synthesizeSpeechWithFallback(primaryAdapter, text) {
        const summaries = this.#hosts.getHostSummaries();
        const candidates = [];
        const seen = new Set();
        const addCandidate = (host) => {
            if (!host || seen.has(host.id))
                return;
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
            if (!summary.connected || !summary.enabled || !summary.ttsAvailable)
                continue;
            addCandidate(this.#hosts.getAdapter(summary.id));
        }
        if (primaryAdapter) {
            addCandidate(primaryAdapter);
        }
        let lastT3Error = null;
        for (const candidate of candidates) {
            try {
                const audio = await candidate.synthesizeSpeech(text);
                if (audio.bytes.byteLength > 0) {
                    return audio;
                }
            }
            catch (err) {
                lastT3Error = err instanceof Error ? err.message : String(err);
            }
        }
        const fallback = await this.#fallbackSynthesizeSpeech(text);
        if (fallback && fallback.bytes.byteLength > 0) {
            if (lastT3Error) {
                process.stderr.write(`[t3-office:vakhter] T3 TTS unavailable (${lastT3Error}); speaking with local fallback TTS\n`);
            }
            return fallback;
        }
        throw new Error(lastT3Error ??
            "Нет доступного TTS: установите локальную модель TTS или облачный ключ в T3 Code (Settings → Voice).");
    }
    #resolveHostForSpeaker(speakerId, speakerName) {
        const summaries = this.#hosts.getHostSummaries();
        const normalizedDiscordId = speakerId.length > 0
            ? speakerId.startsWith("u:discord:")
                ? speakerId
                : `u:discord:${speakerId}`
            : "";
        const normName = speakerName.trim().toLowerCase();
        for (const summary of summaries) {
            if (!summary.connected || !summary.enabled)
                continue;
            const owned = this.#hosts.isHostOwner
                ? (normalizedDiscordId.length > 0 &&
                    this.#hosts.isHostOwner(summary.id, normalizedDiscordId, speakerName)) ||
                    this.#hosts.isHostOwner(summary.id, speakerId, speakerName)
                : normName.length > 0 && summary.ownerName.trim().toLowerCase() === normName;
            if (owned) {
                const adapter = this.#hosts.getAdapter(summary.id);
                if (adapter)
                    return adapter;
            }
        }
        return this.#resolveFirstAvailableHost();
    }
    #resolveFirstAvailableHost() {
        const summaries = this.#hosts.getHostSummaries();
        if (this.#preferredHostId) {
            const preferred = summaries.find((s) => s.id === this.#preferredHostId && s.connected && s.enabled);
            if (preferred) {
                const adapter = this.#hosts.getAdapter(preferred.id);
                if (adapter)
                    return adapter;
            }
        }
        for (const summary of summaries) {
            if (!summary.connected || !summary.enabled)
                continue;
            if (this.#threads.has(summary.id)) {
                const adapter = this.#hosts.getAdapter(summary.id);
                if (adapter)
                    return adapter;
            }
        }
        for (const summary of summaries) {
            if (!summary.connected || !summary.enabled)
                continue;
            const adapter = this.#hosts.getAdapter(summary.id);
            if (adapter)
                return adapter;
        }
        return null;
    }
    #armLaneListenTimer(lane) {
        this.#clearLaneListenTimer(lane);
        if (this.#hasLaneVoiceActivity(lane))
            return;
        const { activeTranscript } = lane.hotwords;
        const submitAfterMs = soundsUnfinished(activeTranscript)
            ? Math.max(this.#payloadSubmitTimeoutMs, UNFINISHED_PAYLOAD_SUBMIT_TIMEOUT_MS)
            : this.#payloadSubmitTimeoutMs;
        const waitMs = activeTranscript.length > 0
            ? Math.min(this.#listenTimeoutMs, submitAfterMs)
            : this.#listenTimeoutMs;
        lane.listenTimer = setTimeout(() => {
            lane.listenTimer = null;
            const flushed = lane.hotwords.forceSubmit();
            if (!flushed || isTrivialFillerPayload(flushed.displayCommand)) {
                this.#syncStatus();
                this.#syncKeepalive();
                if (!flushed)
                    void this.#playChimeSafe("cancel");
                return;
            }
            this.#submitVoiceCommand(lane, this.#resolveHostForSpeaker(lane.speakerId, lane.speakerName), flushed);
        }, Math.max(0, lane.speechEndedAt + waitMs - Date.now()));
    }
    #clearLaneListenTimer(lane) {
        if (lane.listenTimer) {
            clearTimeout(lane.listenTimer);
            lane.listenTimer = null;
        }
    }
    async #playChimeSafe(kind) {
        if (kind === "cancel" && this.#isAnyHumanSpeaking())
            return;
        if (kind === "error")
            await this.#waitForQuiet(() => !this.isConnected());
        try {
            await this.#output?.playChime(kind);
        }
        catch {
            void 0;
        }
    }
    #updateStatus(patch) {
        this.#status = {
            ...this.#status,
            ...patch,
            updatedAt: Date.now(),
        };
        this.#onStatusChange?.(this.#status);
    }
}
