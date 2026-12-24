import { afterEach, describe, expect, it, vi } from "vitest";
import { Upsampler16kMonoTo48kStereo, openPollyTtsPcm48kStereoStream, signPollyHeaders, splitPollyText, } from "./pollyTts.js";
const TEST_CONFIG = {
    accessKeyId: "AKIAIOSFODNN7EXAMPLE",
    secretAccessKey: "wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY",
    region: "eu-central-1",
    voice: "Maxim",
    engine: "standard",
};
describe("pollyTts", () => {
    afterEach(() => {
        vi.restoreAllMocks();
    });
    it("signs AWS SigV4 headers deterministically for Polly /v1/speech", () => {
        const body = Buffer.from(JSON.stringify({
            Engine: "standard",
            OutputFormat: "pcm",
            SampleRate: "16000",
            Text: "Привет",
            VoiceId: "Maxim",
        }), "utf8");
        const headers = signPollyHeaders(body, {
            host: "polly.eu-central-1.amazonaws.com",
            region: "eu-central-1",
            accessKeyId: TEST_CONFIG.accessKeyId,
            secretAccessKey: TEST_CONFIG.secretAccessKey,
            now: new Date("2026-04-01T12:00:00Z"),
        });
        expect(headers["Content-Type"]).toBe("application/json");
        expect(headers["X-Amz-Date"]).toBe("20260401T120000Z");
        expect(headers.Authorization).toMatch(/^AWS4-HMAC-SHA256 Credential=AKIAIOSFODNN7EXAMPLE\/20260401\/eu-central-1\/polly\/aws4_request, SignedHeaders=content-type;host;x-amz-date, Signature=[0-9a-f]{64}$/);
    });
    it("upsamples 16kHz mono PCM16 to 48kHz stereo with linear interpolation across odd chunk splits", () => {
        const src = Buffer.alloc(6);
        src.writeInt16LE(0, 0);
        src.writeInt16LE(300, 2);
        src.writeInt16LE(600, 4);
        const whole = new Upsampler16kMonoTo48kStereo().feed(src);
        expect(whole.byteLength).toBe(3 * 3 * 4);
        const samples = [];
        for (let i = 0; i < whole.byteLength; i += 4) {
            const left = whole.readInt16LE(i);
            const right = whole.readInt16LE(i + 2);
            expect(left).toBe(right);
            samples.push(left);
        }
        expect(samples).toEqual([0, 0, 0, 100, 200, 300, 400, 500, 600]);
        const splitUpsampler = new Upsampler16kMonoTo48kStereo();
        const partA = splitUpsampler.feed(src.subarray(0, 3));
        const partB = splitUpsampler.feed(src.subarray(3));
        expect(Buffer.concat([partA, partB])).toEqual(whole);
    });
    it("splits long text cleanly at word boundaries under Polly's character limit", () => {
        const longText = Array.from({ length: 40 }, () => "слово").join(" ");
        const parts = splitPollyText(longText, 50);
        expect(parts.length).toBeGreaterThan(1);
        for (const p of parts) {
            expect(p.length).toBeLessThanOrEqual(50);
        }
        expect(parts.join(" ")).toBe(longText);
    });
    it("streams Polly Maxim PCM as 48kHz stereo and destroys immediately on AbortSignal", async () => {
        const pcmChunk = Buffer.alloc(4);
        pcmChunk.writeInt16LE(1200, 0);
        pcmChunk.writeInt16LE(1500, 2);
        let cancelCount = 0;
        const fetchMock = vi.fn(async (_url, init) => {
            const bodyText = Buffer.from(init?.body).toString("utf8");
            const parsed = JSON.parse(bodyText);
            expect(parsed.VoiceId).toBe("Maxim");
            expect(parsed.OutputFormat).toBe("pcm");
            expect(parsed.SampleRate).toBe("16000");
            let sent = 0;
            const body = new ReadableStream({
                pull(controller) {
                    if (sent === 0) {
                        sent += 1;
                        controller.enqueue(pcmChunk);
                    }
                    else {
                        return new Promise(() => undefined);
                    }
                },
                cancel() {
                    cancelCount += 1;
                },
            });
            return new Response(body, { status: 200 });
        });
        vi.stubGlobal("fetch", fetchMock);
        const abort = new AbortController();
        const { stream } = await openPollyTtsPcm48kStereoStream("Привет, команда", TEST_CONFIG, abort.signal);
        const firstChunk = await new Promise((resolve, reject) => {
            stream.once("data", (chunk) => resolve(chunk));
            stream.once("error", reject);
        });
        expect(firstChunk.byteLength).toBe(2 * 3 * 4);
        abort.abort();
        await vi.waitFor(() => {
            expect(stream.destroyed).toBe(true);
            expect(cancelCount).toBe(1);
        });
    });
});
