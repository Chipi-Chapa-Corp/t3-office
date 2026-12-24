import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { installFakeCommand, installFakeOfficeVoice, PIECE_BYTES, readVoiceLog } from "./discord/fakeOfficeVoice.js";
import { startOfficeServer } from "./index.js";
let directory;
let office;
const installOfficeVoice = (name, onRequest) => installFakeOfficeVoice(directory, name, onRequest);
const voiceLog = () => readVoiceLog(directory);
function readAloud(text, signal) {
    return fetch(`http://127.0.0.1:${office.port}/api/read-aloud`, {
        method: "POST",
        body: text,
        signal,
    });
}
async function spoken(response) {
    return Buffer.from(await response.arrayBuffer());
}
describe("read aloud", () => {
    beforeEach(async () => {
        directory = fs.mkdtempSync(path.join(os.tmpdir(), "read-aloud-"));
        vi.stubEnv("PATH", directory);
        vi.stubEnv("OFFICE_SPEECH_BIN", installOfficeVoice("speech", "say(id, 1); finish(id);"));
        installFakeCommand(directory, "espeak-ng", `process.stdout.write(Buffer.concat([Buffer.alloc(44), Buffer.alloc(${PIECE_BYTES} / 2, 2)]));`);
        office = await startOfficeServer({ port: 0, demoMode: true });
    });
    afterEach(async () => {
        await office.close();
        vi.unstubAllEnvs();
        fs.rmSync(directory, { recursive: true });
    });
    it("speaks for an agent whose host has no voice of its own", async () => {
        expect(office.hosts.getHostSummaries().every((host) => !host.ttsAvailable)).toBe(true);
        const response = await readAloud("Готово.");
        expect(response.status).toBe(200);
        expect(await spoken(response)).toEqual(Buffer.alloc(PIECE_BYTES, 1));
    });
    it("sends the beginning while the rest is still being synthesized, and stops with the listener", async () => {
        vi.stubEnv("OFFICE_SPEECH_BIN", installOfficeVoice("speech-endless", "setInterval(() => say(id, 1), 100);"));
        const listener = new AbortController();
        const response = await readAloud("A long report.", listener.signal);
        const first = await response.body.getReader().read();
        expect(first.value[0]).toBe(1);
        expect(voiceLog()).not.toContain("cancel 1");
        listener.abort();
        await vi.waitFor(() => expect(voiceLog()).toContain("cancel 1"));
    });
    it("keeps one voice process for all sentences and listeners", async () => {
        const reports = await Promise.all(["One. Two!", "Three."].map(async (text) => spoken(await readAloud(text))));
        const sentence = Buffer.alloc(PIECE_BYTES, 1);
        expect(reports).toEqual([Buffer.concat([sentence, sentence]), sentence]);
        expect(voiceLog()).toHaveLength(1);
    });
    it("starts the voice again after it crashed", async () => {
        vi.stubEnv("OFFICE_SPEECH_BIN", installOfficeVoice("speech-fragile", 'if (text === "Crash.") process.exit(1); say(id, 1); finish(id);'));
        expect(await spoken(await readAloud("Crash."))).toEqual(Buffer.alloc(PIECE_BYTES, 2));
        expect(await spoken(await readAloud("Done."))).toEqual(Buffer.alloc(PIECE_BYTES, 1));
    });
    it.each([
        ["crashes", "process.exit(1);"],
        ["hangs", ""],
    ])("uses the backup voice when the main one %s", async (_, body) => {
        vi.stubEnv("OFFICE_SPEECH_BIN", installOfficeVoice("speech-broken", body));
        expect(await spoken(await readAloud("Done."))).toEqual(Buffer.alloc(PIECE_BYTES, 2));
    });
    it("still lets a slow main voice speak when the backup one is broken", async () => {
        vi.stubEnv("OFFICE_SPEECH_BIN", installOfficeVoice("speech-slow", "setTimeout(() => { say(id, 1); finish(id); }, 3500);"));
        installFakeCommand(directory, "espeak-ng", "process.exit(1);");
        expect(await spoken(await readAloud("Done."))).toEqual(Buffer.alloc(PIECE_BYTES, 1));
    });
    it("explains itself when nothing can speak", async () => {
        vi.stubEnv("OFFICE_SPEECH_BIN", path.join(directory, "missing"));
        fs.rmSync(path.join(directory, "espeak-ng"));
        const response = await readAloud("Done.");
        expect(response.status).toBe(503);
        expect(await response.text()).toContain("not working");
    });
    it("does not pass a cut-off speech for a finished one", async () => {
        vi.stubEnv("OFFICE_SPEECH_BIN", installOfficeVoice("speech-dying", "say(id, 1); setTimeout(() => process.exit(1), 100);"));
        await expect(readAloud("Done.").then(spoken)).rejects.toThrow();
    });
    it("reads words only, one sentence at a time, and refuses a message without words", async () => {
        vi.stubEnv("OFFICE_SPEECH_BIN", installOfficeVoice("speech-echo", "log(text); say(id, 1); finish(id);"));
        const report = "## Done\n- **first** item\n- second\n\n|---|---|\n```ts\nconst x = 1;\n```";
        await spoken(await readAloud(report));
        expect(voiceLog().slice(1).map((line) => line.trim())).toEqual(["Done", "first item", "second"]);
        expect((await readAloud("```ts\nconst x = 1;\n```")).status).toBe(422);
    });
});
