import { describe, expect, it, vi } from "vitest";
import type { T3SocketHandle, T3Transport } from "./transport.ts";
import { T3VoiceClient } from "./voiceClient.ts";

function makeSpeechPcm16(samples: number): Uint8Array {
  const buf = new Int16Array(samples);
  for (let i = 0; i < samples; i += 1) {
    buf[i] = Math.round(Math.sin(i * 0.15) * 4000);
  }
  return new Uint8Array(buf.buffer);
}

describe("T3VoiceClient rolling live preview", () => {
  it("streams interim transcripts for supportsStreaming:false local models without concurrent overlap", async () => {
    vi.useFakeTimers();
    try {
      let inFlight = 0;
      let maxConcurrent = 0;
      let callIndex = 0;

      const transport: T3Transport = {
        async request(method, path) {
          if (method === "GET" && path === "/api/voice/status") {
            return {
              status: 200,
              headers: { "content-type": "application/json" },
              body: new TextEncoder().encode(
                JSON.stringify({
                  supported: true,
                  state: "ready",
                  supportsStreaming: false,
                  supportsBufferedStreaming: true,
                }),
              ),
            };
          }
          if (method === "GET" && path === "/api/voice/cloud/keys") {
            return {
              status: 200,
              headers: { "content-type": "application/json" },
              body: new TextEncoder().encode(JSON.stringify({ openai: false })),
            };
          }
          if (method === "GET" && path.startsWith("/api/voice/synthesis/")) {
            return { status: 404, headers: { "content-type": "text/plain" }, body: new Uint8Array() };
          }
          if (method === "POST" && path === "/api/voice/transcribe") {
            inFlight += 1;
            maxConcurrent = Math.max(maxConcurrent, inFlight);
            callIndex += 1;
            const label = callIndex === 1 ? "привет мир" : "привет мир как дела";
            await Promise.resolve();
            inFlight -= 1;
            return {
              status: 200,
              headers: { "content-type": "application/json" },
              body: new TextEncoder().encode(JSON.stringify({ text: label })),
            };
          }
          return { status: 404, headers: { "content-type": "text/plain" }, body: new Uint8Array() };
        },
        async openWebSocket(): Promise<T3SocketHandle> {
          throw new Error("Should not open /ws/voice for supportsStreaming:false model");
        },
      };

      const client = new T3VoiceClient(transport);
      const interim: string[] = [];
      let finishedText: string | null = null;
      let readyCount = 0;

      const stream = await client.startLiveStream({
        onReady: () => {
          readyCount += 1;
        },
        onTranscript: (_committed, tentative) => {
          interim.push(tentative);
        },
        onFinished: (text) => {
          finishedText = text;
        },
        onError: (msg) => {
          throw new Error(`Unexpected voice error: ${msg}`);
        },
      });

      await Promise.resolve();
      expect(readyCount).toBe(1);

      stream.feedPcm16(makeSpeechPcm16(10_000));
      await vi.advanceTimersByTimeAsync(750);
      expect(interim).toEqual(["привет мир"]);

      stream.feedPcm16(makeSpeechPcm16(10_000));
      stream.finish();
      await vi.advanceTimersByTimeAsync(50);

      expect(finishedText).toBe("привет мир как дела");
      expect(maxConcurrent).toBe(1);
    } finally {
      vi.useRealTimers();
    }
  });
});
