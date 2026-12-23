import fs from "node:fs";
import path from "node:path";
import type { AgentSpeaker, AgentSpeechState } from "@t3-office/protocol";
import { z } from "zod";
import { cleanTextForSpeech } from "./audioPcm.ts";

export const MAX_PHRASE_LENGTH = 200;
export const MAX_WAITING_PHRASES = 6;
export const MIN_PHRASE_INTERVAL_MS = 60_000;
export const PHRASE_TTL_MS = 120_000;
export const FRESH_AFTER_PAUSE_MS = 30_000;
export const QUIET_BEFORE_SPEECH_MS = 1_200;
const TICK_MS = 50;
const MAX_INTERRUPTIONS = 3;
const REPEAT_AFTER_MS = 10_000;
const WORD_SEARCH_MS = 1_200;
const PLAYBACK_TAIL_MS = 100;
const SPEECH_CHARS_PER_SECOND = 14;
const PCM_FRAME_MS = 20;
const PCM_BYTES_PER_MS = 192;
const PCM_FRAME_BYTES = PCM_FRAME_MS * PCM_BYTES_PER_MS;
const MAX_AGENT_NAME_LENGTH = 40;
const ECHO_TAIL_MS = 1_000;
const ECHO_WORD_SHARE = 0.7;

const SettingsSchema = z.object({
  allowedHostIds: z.array(z.string()),
  paused: z.boolean(),
});

export interface SpeechCall {
  isConnected(): boolean;
  isFloorFree(): boolean;
  play(pcm48kStereo: Uint8Array, signal: AbortSignal): Promise<number>;
}

export interface AgentSpeechQueueOptions {
  readonly settingsFile: string | null;
  readonly call: SpeechCall;
  readonly findSpeakingAgent: (hostId: string, threadId: string) => AgentSpeaker | null;
  readonly synthesize: (hostId: string, text: string) => Promise<Uint8Array>;
  readonly onChange: (state: AgentSpeechState) => void;
}

export type SpeechRefusal =
  | "disabled"
  | "private_room"
  | "no_call"
  | "empty"
  | "too_long"
  | "too_often"
  | "queue_full";

export type SayResult =
  | { readonly status: "queued" | "paused" }
  | { readonly status: SpeechRefusal; readonly retryAfterSeconds?: number };

interface Phrase {
  readonly hostId: string;
  readonly threadId: string;
  readonly speaker: AgentSpeaker;
  readonly spoken: string;
  readonly requestedAt: number;
  pcm: Uint8Array | null;
  isSynthesizing: boolean;
  resumeAtMs: number;
  interruptedAt: number | null;
  interruptions: number;
}

function words(text: string): string[] {
  return text.toLowerCase().replaceAll("ё", "е").match(/[\p{L}\p{N}]+/gu) ?? [];
}

function pcmDurationMs(pcm: Uint8Array): number {
  return pcm.byteLength / PCM_BYTES_PER_MS;
}

function frameEnergy(pcm: Uint8Array, atMs: number): number {
  const view = new DataView(pcm.buffer, pcm.byteOffset + atMs * PCM_BYTES_PER_MS, PCM_FRAME_BYTES);
  let energy = 0;
  for (let offset = 0; offset < PCM_FRAME_BYTES; offset += 4) {
    energy += Math.abs(view.getInt16(offset, true));
  }
  return energy;
}

function findWordStart(pcm: Uint8Array, stoppedAtMs: number): number {
  const lastFrame = Math.min(stoppedAtMs, pcmDurationMs(pcm)) - PCM_FRAME_MS;
  let quietestAtMs = 0;
  let quietest = Infinity;
  for (
    let atMs = Math.max(0, Math.floor((stoppedAtMs - WORD_SEARCH_MS) / PCM_FRAME_MS) * PCM_FRAME_MS);
    atMs <= lastFrame;
    atMs += PCM_FRAME_MS
  ) {
    const energy = frameEnergy(pcm, atMs);
    if (energy <= quietest) {
      quietest = energy;
      quietestAtMs = atMs;
    }
  }
  return quietestAtMs;
}

function shortenName(title: string): string {
  const name = title.replace(/[^\p{L}\p{N}\s.,:+#-]/gu, " ").replace(/\s+/g, " ").trim();
  if (name.length <= MAX_AGENT_NAME_LENGTH) return name;
  return name.slice(0, MAX_AGENT_NAME_LENGTH).replace(/[\s.,:-]+\S*$/, "");
}

function introduce(agentName: string, text: string): string {
  return /[а-яё]/i.test(text) ? `Агент ${agentName}. ${text}` : `Agent ${agentName}. ${text}`;
}

export class AgentSpeechQueue {
  readonly #options: AgentSpeechQueueOptions;
  readonly #allowedHostIds: Set<string>;
  readonly #acceptedAtByAgent = new Map<string, number>();
  #paused: boolean;
  #phrases: Phrase[] = [];
  #speaking: { readonly phrase: Phrase; readonly playback: AbortController } | null = null;
  #lastSpoken: { readonly words: ReadonlySet<string>; endedAt: number } | null = null;
  #quietSince: number | null = null;
  #ticker: ReturnType<typeof setInterval> | null = null;
  #publishedState = "";

  constructor(options: AgentSpeechQueueOptions) {
    this.#options = options;
    const settings = this.#loadSettings();
    this.#allowedHostIds = new Set(settings.allowedHostIds);
    this.#paused = settings.paused;
  }

  getState(): AgentSpeechState {
    const waiting = this.#phrases.filter((phrase) => phrase !== this.#speaking?.phrase);
    return {
      allowedHostIds: [...this.#allowedHostIds],
      paused: this.#paused,
      speaker: this.#speaking?.phrase.speaker ?? null,
      waiting: waiting.length,
      waitingSeconds: Math.round(
        waiting.reduce((total, phrase) => total + this.#remainingMs(phrase), 0) / 1_000,
      ),
    };
  }

  isAllowed(hostId: string): boolean {
    return this.#allowedHostIds.has(hostId);
  }

  get isEnabled(): boolean {
    return this.#allowedHostIds.size > 0;
  }

  setAllowed(hostId: string, allowed: boolean): void {
    if (allowed) this.#allowedHostIds.add(hostId);
    else this.#allowedHostIds.delete(hostId);
    this.#saveSettings();
    this.#dropForbiddenAndStale();
    this.#publish();
  }

  setPaused(paused: boolean): { readonly droppedAsStale: number } {
    const waitingBefore = this.#phrases.length;
    if (paused) {
      this.#speaking?.playback.abort();
    } else if (this.#paused) {
      const freshSince = Date.now() - FRESH_AFTER_PAUSE_MS;
      this.#phrases = this.#phrases.filter(
        (phrase) => phrase.interruptedAt !== null || phrase.requestedAt >= freshSince,
      );
    }
    this.#paused = paused;
    this.#saveSettings();
    this.#dropForbiddenAndStale();
    this.#publish();
    return { droppedAsStale: waitingBefore - this.#phrases.length };
  }

  say(hostId: string, threadId: string, rawText: string): SayResult {
    if (!this.isAllowed(hostId)) return { status: "disabled" };
    const agent = this.#options.findSpeakingAgent(hostId, threadId);
    if (agent === null) return { status: "private_room" };
    if (!this.#options.call.isConnected()) return { status: "no_call" };
    const text = cleanTextForSpeech(rawText);
    if (text.length === 0) return { status: "empty" };
    if (text.length > MAX_PHRASE_LENGTH) return { status: "too_long" };

    const now = Date.now();
    const agentKey = `${hostId}:${threadId}`;
    const waitMs = (this.#acceptedAtByAgent.get(agentKey) ?? -Infinity) + MIN_PHRASE_INTERVAL_MS - now;
    if (waitMs > 0) return { status: "too_often", retryAfterSeconds: Math.ceil(waitMs / 1_000) };

    const speaker = { ...agent, name: shortenName(agent.name) };
    const phrase: Phrase = {
      hostId,
      threadId,
      speaker,
      spoken: introduce(speaker.name, text),
      requestedAt: now,
      pcm: null,
      isSynthesizing: false,
      resumeAtMs: 0,
      interruptedAt: null,
      interruptions: 0,
    };
    const outdated = this.#phrases.findIndex(
      (waiting) =>
        waiting.hostId === hostId &&
        waiting.threadId === threadId &&
        waiting !== this.#speaking?.phrase &&
        waiting.interruptedAt === null,
    );
    if (outdated >= 0) {
      this.#phrases[outdated] = phrase;
    } else {
      if (this.getState().waiting >= MAX_WAITING_PHRASES) return { status: "queue_full" };
      this.#phrases.push(phrase);
    }
    this.#acceptedAtByAgent.set(agentKey, now);
    this.#ticker ??= setInterval(() => this.#tick(), TICK_MS);
    this.#publish();
    return { status: this.#paused ? "paused" : "queued" };
  }

  isOwnVoice(heardAt: number, text: string): boolean {
    if (!this.#lastSpoken || heardAt > this.#lastSpoken.endedAt + ECHO_TAIL_MS) return false;
    const heard = words(text);
    const { words: spoken } = this.#lastSpoken;
    return heard.filter((word) => spoken.has(word)).length >= heard.length * ECHO_WORD_SHARE;
  }

  dispose(): void {
    this.#phrases = [];
    this.#speaking?.playback.abort();
    this.#stopTicking();
  }

  #tick(): void {
    this.#dropForbiddenAndStale();
    if (!this.#options.call.isFloorFree()) {
      this.#quietSince = null;
      this.#speaking?.playback.abort();
    } else if (!this.#speaking) {
      this.#quietSince ??= Date.now();
      this.#speakNext(Date.now() - this.#quietSince >= QUIET_BEFORE_SPEECH_MS);
    }
    this.#publish();
    if (this.#phrases.length === 0 && !this.#speaking) this.#stopTicking();
  }

  #stopTicking(): void {
    if (this.#ticker) clearInterval(this.#ticker);
    this.#ticker = null;
    this.#quietSince = null;
  }

  #speakNext(isQuiet: boolean): void {
    const next = this.#phrases[0];
    if (!next || this.#paused) return;
    if (next.pcm) {
      if (isQuiet) void this.#speak(next, next.pcm);
    } else if (!next.isSynthesizing) {
      void this.#synthesize(next);
    }
  }

  async #synthesize(phrase: Phrase): Promise<void> {
    phrase.isSynthesizing = true;
    try {
      phrase.pcm = await this.#options.synthesize(phrase.hostId, phrase.spoken);
    } catch (err) {
      this.#abandon(phrase, err);
    }
  }

  async #speak(phrase: Phrase, pcm: Uint8Array): Promise<void> {
    const playback = new AbortController();
    this.#speaking = { phrase, playback };
    this.#lastSpoken = { words: new Set(words(phrase.spoken)), endedAt: Infinity };
    if (phrase.interruptedAt !== null && Date.now() - phrase.interruptedAt > REPEAT_AFTER_MS) {
      phrase.resumeAtMs = 0;
    }
    try {
      const playedMs = await this.#options.call.play(
        pcm.subarray(phrase.resumeAtMs * PCM_BYTES_PER_MS),
        playback.signal,
      );
      const stoppedAtMs = phrase.resumeAtMs + playedMs;
      if (!this.#paused) phrase.interruptions += 1;
      if (
        stoppedAtMs >= pcmDurationMs(pcm) - PLAYBACK_TAIL_MS ||
        phrase.interruptions > MAX_INTERRUPTIONS
      ) {
        this.#remove(phrase);
      } else {
        phrase.resumeAtMs = findWordStart(pcm, stoppedAtMs);
        phrase.interruptedAt = Date.now();
      }
    } catch (err) {
      this.#abandon(phrase, err);
    } finally {
      this.#speaking = null;
      this.#lastSpoken.endedAt = Date.now();
      this.#quietSince = null;
      this.#publish();
    }
  }

  #abandon(phrase: Phrase, err: unknown): void {
    this.#remove(phrase);
    const reason = err instanceof Error ? err.message : String(err);
    process.stderr.write(`[t3-office:agent-speech] Could not speak for an agent: ${reason}\n`);
  }

  #remove(phrase: Phrase): void {
    this.#phrases = this.#phrases.filter((other) => other !== phrase);
  }

  #dropForbiddenAndStale(): void {
    const { call, findSpeakingAgent } = this.#options;
    const isConnected = call.isConnected();
    const isPermitted = ({ hostId, threadId }: Phrase) =>
      isConnected && this.isAllowed(hostId) && findSpeakingAgent(hostId, threadId) !== null;
    const speaking = this.#speaking;
    if (speaking && !isPermitted(speaking.phrase)) speaking.playback.abort();
    this.#phrases = this.#phrases.filter(
      (phrase) =>
        isPermitted(phrase) &&
        (phrase === speaking?.phrase || Date.now() - phrase.requestedAt < PHRASE_TTL_MS),
    );
  }

  #remainingMs(phrase: Phrase): number {
    return phrase.pcm
      ? pcmDurationMs(phrase.pcm) - phrase.resumeAtMs
      : (phrase.spoken.length / SPEECH_CHARS_PER_SECOND) * 1_000;
  }

  #publish(): void {
    const state = this.getState();
    const serialized = JSON.stringify(state);
    if (serialized === this.#publishedState) return;
    this.#publishedState = serialized;
    this.#options.onChange(state);
  }

  #loadSettings(): z.infer<typeof SettingsSchema> {
    const { settingsFile } = this.#options;
    if (settingsFile && fs.existsSync(settingsFile)) {
      try {
        return SettingsSchema.parse(JSON.parse(fs.readFileSync(settingsFile, "utf8")));
      } catch (err) {
        process.stderr.write(`[t3-office:agent-speech] Ignoring unreadable settings: ${String(err)}\n`);
      }
    }
    return { allowedHostIds: [], paused: false };
  }

  #saveSettings(): void {
    const { settingsFile } = this.#options;
    if (!settingsFile) return;
    const settings = { allowedHostIds: [...this.#allowedHostIds], paused: this.#paused };
    fs.mkdirSync(path.dirname(settingsFile), { recursive: true });
    fs.writeFileSync(`${settingsFile}.tmp`, JSON.stringify(settings), "utf8");
    fs.renameSync(`${settingsFile}.tmp`, settingsFile);
  }
}
