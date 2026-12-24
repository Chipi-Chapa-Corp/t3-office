import fs from "node:fs/promises";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { computePcm16Rms } from "./audioPcm.js";
import { encodePcm16MonoToWav } from "./azureSpeech.js";
export const CALL_RECORDINGS_DIRECTORY = "vakhter-recordings";
export const UTTERANCES_FILE = "utterances.jsonl";
export const TURNS_FILE = "turns.jsonl";
const PURGE_INTERVAL_MS = 60 * 60_000;
const DAY_MS = 24 * 60 * 60_000;
const DAY_DIRECTORY = /^\d{4}-\d{2}-\d{2}$/;
function dayOf(timestamp) {
    return new Date(timestamp).toISOString().slice(0, 10);
}
export async function listRecordedDays(directory) {
    return (await fs.readdir(directory)).filter((name) => DAY_DIRECTORY.test(name)).sort();
}
export async function readRecords(file) {
    if (!existsSync(file))
        return [];
    return (await fs.readFile(file, "utf8"))
        .split("\n")
        .filter((line) => line.length > 0)
        .map((line) => JSON.parse(line));
}
export class CallRecorder {
    #retentionDays;
    #directory;
    #maxBytes;
    #settingsFile;
    #purgeTimer;
    #settings;
    #writes = Promise.resolve();
    constructor(options) {
        this.#retentionDays = options.retentionDays;
        this.#directory = options.directory;
        this.#maxBytes = options.maxBytes;
        this.#settingsFile = path.join(options.directory, "settings.json");
        mkdirSync(options.directory, { recursive: true, mode: 0o700 });
        this.#settings = existsSync(this.#settingsFile)
            ? JSON.parse(readFileSync(this.#settingsFile, "utf8"))
            : { enabled: true, skippedSpeakerIds: [] };
        this.#enqueue(() => this.#purge());
        this.#purgeTimer = setInterval(() => this.#enqueue(() => this.#purge()), PURGE_INTERVAL_MS);
        this.#purgeTimer.unref();
    }
    get isEnabled() {
        return this.#settings.enabled;
    }
    setEnabled(enabled) {
        this.#saveSettings({ ...this.#settings, enabled });
    }
    includeSpeaker(speakerId) {
        this.#saveSettings({
            ...this.#settings,
            skippedSpeakerIds: this.#settings.skippedSpeakerIds.filter((id) => id !== speakerId),
        });
    }
    skipSpeaker(speakerId) {
        this.includeSpeaker(speakerId);
        this.#saveSettings({
            ...this.#settings,
            skippedSpeakerIds: [...this.#settings.skippedSpeakerIds, speakerId],
        });
        this.#enqueue(() => this.#deleteSpeaker(speakerId));
        return this.#writes;
    }
    recordUtterance(audio, decision) {
        if (!this.isEnabled || this.#settings.skippedSpeakerIds.includes(audio.speakerId))
            return;
        const { pcm16, speakerId, speakerName, startedAt, speechEndedAt } = audio;
        const record = {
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
    recordTurn(turn) {
        if (!this.isEnabled)
            return;
        const record = { ...turn, at: Date.now() };
        this.#enqueue(async () => {
            await this.#append(await this.#openDay(record.at), TURNS_FILE, record);
        });
    }
    dispose() {
        clearInterval(this.#purgeTimer);
        return this.#writes;
    }
    #enqueue(task) {
        this.#writes = this.#writes.then(task).catch((err) => {
            process.stderr.write(`[t3-office:vakhter] Call recording failed: ${String(err)}\n`);
        });
    }
    #saveSettings(settings) {
        this.#settings = settings;
        writeFileSync(this.#settingsFile, JSON.stringify(settings, null, 2), { mode: 0o600 });
    }
    async #openDay(timestamp) {
        const directory = path.join(this.#directory, dayOf(timestamp));
        await fs.mkdir(directory, { recursive: true, mode: 0o700 });
        return directory;
    }
    #append(directory, file, record) {
        return fs.appendFile(path.join(directory, file), `${JSON.stringify(record)}\n`, { mode: 0o600 });
    }
    async #deleteSpeaker(speakerId) {
        for (const day of await listRecordedDays(this.#directory)) {
            const directory = path.join(this.#directory, day);
            const file = path.join(directory, UTTERANCES_FILE);
            const records = await readRecords(file);
            const kept = records.filter((record) => record.speakerId !== speakerId);
            if (kept.length === records.length)
                continue;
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
    async #purge() {
        const oldestKeptDay = dayOf(Date.now() - this.#retentionDays * DAY_MS);
        const audioFiles = [];
        for (const day of await listRecordedDays(this.#directory)) {
            const directory = path.join(this.#directory, day);
            if (day < oldestKeptDay) {
                await fs.rm(directory, { recursive: true });
                continue;
            }
            for (const name of (await fs.readdir(directory)).sort()) {
                if (!name.endsWith(".wav"))
                    continue;
                const file = path.join(directory, name);
                audioFiles.push({ file, bytes: (await fs.stat(file)).size });
            }
        }
        let totalBytes = audioFiles.reduce((sum, { bytes }) => sum + bytes, 0);
        for (const { file, bytes } of audioFiles) {
            if (totalBytes <= this.#maxBytes)
                break;
            await fs.rm(file);
            totalBytes -= bytes;
        }
    }
}
