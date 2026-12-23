import fs from "node:fs/promises";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import type { VakhterPhase } from "@t3-office/protocol";
import { computePcm16Rms } from "./audioPcm.ts";
import { encodePcm16MonoToWav } from "./azureSpeech.ts";

export type UtteranceOutcome =
  | "wake"
  | "recall"
  | "append"
  | "continuation"
  | "submit"
  | "cancel"
  | "ignore"
  | "echo"
  | "too_short"
  | "too_quiet"
  | "stt_empty"
  | "stt_noise"
  | "stt_failed"
  | "disconnected";

export interface RecordedAudio {
  readonly speakerId: string;
  readonly speakerName: string;
  readonly pcm16: Uint8Array;
  readonly startedAt: number;
  readonly speechEndedAt: number;
}

export interface UtteranceDecision {
  readonly outcome: UtteranceOutcome;
  readonly turnId: string | null;
  readonly text: string | null;
  readonly phase: VakhterPhase;
  readonly endpointMs: number;
  readonly sttMs: number | null;
}

export interface UtteranceRecord extends UtteranceDecision {
  readonly id: string;
  readonly speakerId: string;
  readonly speakerName: string;
  readonly startedAt: number;
  readonly speechEndedAt: number;
  readonly rms: number;
}

export interface TurnRecord {
  readonly id: string;
  readonly at: number;
  readonly outcome: "answered" | "steered" | "failed";
  readonly steeredInto: string | null;
  readonly speechToSubmitMs: number;
  readonly submitToSentMs: number | null;
  readonly sentToFirstTextMs: number | null;
  readonly firstTextToAudioMs: number | null;
  readonly totalMs: number | null;
}

interface RecorderSettings {
  readonly enabled: boolean;
  readonly skippedSpeakerIds: readonly string[];
}

export interface CallRecorderOptions {
  readonly directory: string;
  readonly retentionDays: number;
  readonly maxBytes: number;
}

export const CALL_RECORDINGS_DIRECTORY = "vakhter-recordings";
export const UTTERANCES_FILE = "utterances.jsonl";
export const TURNS_FILE = "turns.jsonl";
const PURGE_INTERVAL_MS = 60 * 60_000;
const DAY_MS = 24 * 60 * 60_000;
const DAY_DIRECTORY = /^\d{4}-\d{2}-\d{2}$/;

function dayOf(timestamp: number): string {
  return new Date(timestamp).toISOString().slice(0, 10);
}

export async function listRecordedDays(directory: string): Promise<string[]> {
  return (await fs.readdir(directory)).filter((name) => DAY_DIRECTORY.test(name)).sort();
}

export async function readRecords<T>(file: string): Promise<T[]> {
  if (!existsSync(file)) return [];
  return (await fs.readFile(file, "utf8"))
    .split("\n")
    .filter((line) => line.length > 0)
    .map((line) => JSON.parse(line) as T);
}

export class CallRecorder {
  readonly retentionDays: number;
  readonly #directory: string;
  readonly #maxBytes: number;
  readonly #settingsFile: string;
  readonly #purgeTimer: ReturnType<typeof setInterval>;
  #settings: RecorderSettings;
  #isAnnounced = false;
  #writes: Promise<void> = Promise.resolve();

  constructor(options: CallRecorderOptions) {
    this.retentionDays = options.retentionDays;
    this.#directory = options.directory;
    this.#maxBytes = options.maxBytes;
    this.#settingsFile = path.join(options.directory, "settings.json");
    mkdirSync(options.directory, { recursive: true, mode: 0o700 });
    this.#settings = existsSync(this.#settingsFile)
      ? (JSON.parse(readFileSync(this.#settingsFile, "utf8")) as RecorderSettings)
      : { enabled: true, skippedSpeakerIds: [] };
    this.#enqueue(() => this.#purge());
    this.#purgeTimer = setInterval(() => this.#enqueue(() => this.#purge()), PURGE_INTERVAL_MS);
    this.#purgeTimer.unref();
  }

  get isEnabled(): boolean {
    return this.#settings.enabled;
  }

  get isRecording(): boolean {
    return this.#settings.enabled && this.#isAnnounced;
  }

  setEnabled(enabled: boolean): void {
    this.#saveSettings({ ...this.#settings, enabled });
  }

  setAnnounced(announced: boolean): void {
    this.#isAnnounced = announced;
  }

  includeSpeaker(speakerId: string): void {
    this.#saveSettings({
      ...this.#settings,
      skippedSpeakerIds: this.#settings.skippedSpeakerIds.filter((id) => id !== speakerId),
    });
  }

  skipSpeaker(speakerId: string): Promise<void> {
    this.includeSpeaker(speakerId);
    this.#saveSettings({
      ...this.#settings,
      skippedSpeakerIds: [...this.#settings.skippedSpeakerIds, speakerId],
    });
    this.#enqueue(() => this.#deleteSpeaker(speakerId));
    return this.#writes;
  }

  recordUtterance(audio: RecordedAudio, decision: UtteranceDecision): void {
    if (!this.isRecording || this.#settings.skippedSpeakerIds.includes(audio.speakerId)) return;
    const { pcm16, speakerId, speakerName, startedAt, speechEndedAt } = audio;
    const record: UtteranceRecord = {
      id: `${startedAt}-${randomUUID().slice(0, 8)}`,
      speakerId,
      speakerName,
      startedAt,
      speechEndedAt,
      rms: Number(computePcm16Rms(pcm16).toFixed(4)),
      ...decision,
    };
    this.#enqueue(async () => {
      const directory = await this.#openDay(startedAt);
      await fs.writeFile(path.join(directory, `${record.id}.wav`), encodePcm16MonoToWav(pcm16), {
        mode: 0o600,
      });
      await this.#append(directory, UTTERANCES_FILE, record);
    });
  }

  recordTurn(turn: Omit<TurnRecord, "at">): void {
    if (!this.isRecording) return;
    const record: TurnRecord = { ...turn, at: Date.now() };
    this.#enqueue(async () => {
      await this.#append(await this.#openDay(record.at), TURNS_FILE, record);
    });
  }

  flush(): Promise<void> {
    return this.#writes;
  }

  dispose(): Promise<void> {
    clearInterval(this.#purgeTimer);
    return this.#writes;
  }

  #enqueue(task: () => Promise<void>): void {
    this.#writes = this.#writes.then(task).catch((err: unknown) => {
      process.stderr.write(`[t3-office:vakhter] Call recording failed: ${String(err)}\n`);
    });
  }

  #saveSettings(settings: RecorderSettings): void {
    this.#settings = settings;
    writeFileSync(this.#settingsFile, JSON.stringify(settings, null, 2), { mode: 0o600 });
  }

  async #openDay(timestamp: number): Promise<string> {
    const directory = path.join(this.#directory, dayOf(timestamp));
    await fs.mkdir(directory, { recursive: true, mode: 0o700 });
    return directory;
  }

  #append(directory: string, file: string, record: UtteranceRecord | TurnRecord): Promise<void> {
    return fs.appendFile(path.join(directory, file), `${JSON.stringify(record)}\n`, { mode: 0o600 });
  }

  async #deleteSpeaker(speakerId: string): Promise<void> {
    for (const day of await listRecordedDays(this.#directory)) {
      const directory = path.join(this.#directory, day);
      const file = path.join(directory, UTTERANCES_FILE);
      const records = await readRecords<UtteranceRecord>(file);
      const kept = records.filter((record) => record.speakerId !== speakerId);
      if (kept.length === records.length) continue;
      await fs.writeFile(file, kept.map((record) => `${JSON.stringify(record)}\n`).join(""), {
        mode: 0o600,
      });
      for (const record of records) {
        if (record.speakerId === speakerId) {
          await fs.rm(path.join(directory, `${record.id}.wav`), { force: true });
        }
      }
    }
  }

  async #purge(): Promise<void> {
    const oldestKeptDay = dayOf(Date.now() - this.retentionDays * DAY_MS);
    const audioFiles: { readonly file: string; readonly bytes: number }[] = [];
    for (const day of await listRecordedDays(this.#directory)) {
      const directory = path.join(this.#directory, day);
      if (day < oldestKeptDay) {
        await fs.rm(directory, { recursive: true });
        continue;
      }
      for (const name of (await fs.readdir(directory)).sort()) {
        if (!name.endsWith(".wav")) continue;
        const file = path.join(directory, name);
        audioFiles.push({ file, bytes: (await fs.stat(file)).size });
      }
    }
    let totalBytes = audioFiles.reduce((sum, { bytes }) => sum + bytes, 0);
    for (const { file, bytes } of audioFiles) {
      if (totalBytes <= this.#maxBytes) break;
      await fs.rm(file);
      totalBytes -= bytes;
    }
  }
}
