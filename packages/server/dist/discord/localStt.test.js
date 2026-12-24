import fs from "node:fs";
import { describe, expect, it } from "vitest";
import { hasWakeHotword } from "./hotwords.js";
import { transcribeSpeechLocally, transcribeTermsLocally } from "./localStt.js";
const WAV_HEADER_BYTES = 44;
const spokenCommand = fs
    .readFileSync(new URL("./spokenCommand.wav", import.meta.url))
    .subarray(WAV_HEADER_BYTES);
function knockOnTable() {
    const samples = Int16Array.from({ length: 16_000 }, (_, index) => Math.sin(index / 12) * Math.exp(-(index % 8_000) / 700) * 20_000);
    return new Uint8Array(samples.buffer);
}
describe.skipIf(!process.env.STT_MODELS_DIR)("local speech recognition", { timeout: 60_000 }, () => {
    it("hears the wake word and keeps developer terms in English", async () => {
        const text = await transcribeSpeechLocally(spokenCommand);
        expect(hasWakeHotword(text)).toBe(true);
        expect(text.toLowerCase()).toContain("pull request");
    });
    it("hears developer terms the second time", async () => {
        const text = await transcribeTermsLocally(spokenCommand, new AbortController().signal);
        expect(text.toLowerCase()).toContain("реквест");
    });
    it("does not invent words when nobody speaks", async () => {
        expect(await transcribeSpeechLocally(knockOnTable())).toBe("");
    });
});
