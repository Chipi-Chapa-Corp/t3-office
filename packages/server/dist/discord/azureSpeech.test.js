import { describe, expect, it } from "vitest";
import { buildAzureSsml, encodePcm16MonoToWav, monoPcm16ToStereoPcm16 } from "./azureSpeech.js";
describe("azureSpeech helpers", () => {
    it("escapes XML special characters in SSML", () => {
        const ssml = buildAzureSsml(`Check <a & b> "ok"`, "en-US-BrianMultilingualNeural");
        expect(ssml).toContain("en-US-BrianMultilingualNeural");
        expect(ssml).toContain("Check &lt;a &amp; b&gt; &quot;ok&quot;");
    });
    it("upconverts mono PCM16 to interleaved stereo PCM16 accurately", () => {
        const mono = Buffer.alloc(4);
        mono.writeInt16LE(1234, 0);
        mono.writeInt16LE(-5678, 2);
        const stereo = monoPcm16ToStereoPcm16(mono);
        expect(stereo.byteLength).toBe(8);
        expect(stereo.readInt16LE(0)).toBe(1234);
        expect(stereo.readInt16LE(2)).toBe(1234);
        expect(stereo.readInt16LE(4)).toBe(-5678);
        expect(stereo.readInt16LE(6)).toBe(-5678);
    });
    it("wraps PCM16 mono bytes in a valid RIFF WAV header", () => {
        const pcm = new Uint8Array(320);
        const wav = encodePcm16MonoToWav(pcm, 16_000);
        expect(wav.byteLength).toBe(364);
        expect(wav.subarray(0, 4).toString("ascii")).toBe("RIFF");
        expect(wav.subarray(8, 12).toString("ascii")).toBe("WAVE");
        expect(wav.readUInt32LE(24)).toBe(16_000);
        expect(wav.readUInt32LE(40)).toBe(320);
    });
});
