import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { buffer } from "node:stream/consumers";
import { afterEach, expect, it, vi } from "vitest";
import { installFakeOfficeVoice, PIECE_BYTES } from "./fakeOfficeVoice.js";
import { openOfficeVoicePcm48kStereoStream, stopLocalSpeech } from "./localTts.js";
import { decodeToPcm48kStereo } from "./pcmDecoder.js";
const PCM48_STEREO_BYTES_PER_MS = 48 * 4;
const PHRASE_MS = 2_000;
const PIECES = 20;
const PIECE_MS = PIECE_BYTES / 2 / 44.1;
const CODEC_PADDING_MS = 100;
afterEach(() => {
    stopLocalSpeech();
    vi.unstubAllEnvs();
});
const durationMs = (pcm) => pcm.byteLength / PCM48_STEREO_BYTES_PER_MS;
it("plays the office voice from its first sound", async () => {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), "whole-phrase-"));
    vi.stubEnv("OFFICE_SPEECH_BIN", installFakeOfficeVoice(directory, "speech", `for (let piece = 0; piece < ${PIECES}; piece += 1) say(id, 1); finish(id);`));
    const speech = await buffer(await openOfficeVoicePcm48kStereoStream("Раз, два, три.", new AbortController().signal));
    fs.rmSync(directory, { recursive: true });
    expect(Math.abs(durationMs(speech) - PIECES * PIECE_MS)).toBeLessThan(1);
});
it.each(["mp3", "wav"])("plays %s speech from its first sound", async (format) => {
    const encoded = execFileSync("ffmpeg", [
        ...["-loglevel", "error", "-f", "lavfi", "-i", `sine=440:sample_rate=24000:duration=${PHRASE_MS / 1_000}`],
        ...["-f", format, "pipe:1"],
    ]);
    const decodedMs = durationMs(await decodeToPcm48kStereo(encoded));
    expect(decodedMs).toBeGreaterThanOrEqual(PHRASE_MS);
    expect(decodedMs).toBeLessThan(PHRASE_MS + CODEC_PADDING_MS);
});
