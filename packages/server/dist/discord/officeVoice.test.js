import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { installFakeCommand, installFakeOfficeVoice, PIECE_BYTES } from "./fakeOfficeVoice.js";
import { openFirstVoice, stopLocalSpeech } from "./localTts.js";
import { VakhterSession } from "./vakhterSession.js";
const CLOUD_SOUND = Buffer.alloc(400, 9);
let directory;
let session;
describe("voice in the call", () => {
    beforeEach(() => {
        directory = fs.mkdtempSync(path.join(os.tmpdir(), "office-voice-"));
        vi.stubEnv("PATH", directory);
        vi.stubEnv("OFFICE_SPEECH_BIN", path.join(directory, "speech"));
        installFakeCommand(directory, "ffmpeg", "process.stdin.pipe(process.stdout);");
        vi.spyOn(globalThis, "fetch").mockImplementation(async () => new Response(new Uint8Array(CLOUD_SOUND)));
        session = new VakhterSession({
            enabled: true,
            hosts: { getHostSummaries: () => [], getAdapter: () => null },
            azureSpeech: { key: "k", region: "r", voice: "v" },
        });
    });
    afterEach(() => {
        session.dispose();
        stopLocalSpeech();
        vi.restoreAllMocks();
        vi.unstubAllEnvs();
        fs.rmSync(directory, { recursive: true });
    });
    it("is the office voice even when a cloud voice is configured", async () => {
        installFakeOfficeVoice(directory, "speech", "say(id, 1); finish(id);");
        expect(Buffer.from(await session.synthesizeAgentSpeech("host", "Готово."))).toEqual(Buffer.alloc(PIECE_BYTES, 1));
        expect(fetch).not.toHaveBeenCalled();
    });
    it("is the cloud voice when the office voice is broken", async () => {
        const speech = await session.synthesizeAgentSpeech("host", "Готово.");
        expect(speech.byteLength).toBe(CLOUD_SOUND.byteLength * 2);
        expect(speech[0]).toBe(9);
    });
    it("does not change in the middle of a reply because the next sentence waits for its turn", async () => {
        const openBackup = vi.fn(async () => "backup");
        const voice = openFirstVoice(() => delay(3_000, "office"), openBackup, new AbortController().signal, delay(2_900));
        expect(await voice).toBe("office");
        expect(openBackup).not.toHaveBeenCalled();
    });
});
