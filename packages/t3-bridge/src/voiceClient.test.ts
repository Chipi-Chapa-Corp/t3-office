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

function fakeVoiceHost(host: { status: object; models?: object }) {
  const calls: Array<{ path: string; body: string }> = [];
  const answers: Record<string, object | undefined> = {
    "GET /api/voice/status": host.status,
    "GET /api/voice/cloud/keys": {},
    "GET /api/voice/synthesis/local/models": host.models,
    "POST /api/voice/synthesis/local/stream": { token: "tok-123" },
  };
  const transport: T3Transport = {
    async request(method, path, _headers, body) {
      calls.push({ path, body: new TextDecoder().decode(body) });
      const answer = answers[`${method} ${path}`];
      if (answer) {
        return {
          status: 200,
          headers: { "content-type": "application/json" },
          body: new TextEncoder().encode(JSON.stringify(answer)),
        };
      }
      if (method === "GET" && path === "/api/voice/synthesis/audio?token=tok-123") {
        return {
          status: 200,
          headers: { "content-type": "audio/mpeg" },
          body: new Uint8Array([0x49, 0x44, 0x33]),
        };
      }
      return { status: 404, headers: { "content-type": "text/plain" }, body: new Uint8Array() };
    },
    async openWebSocket(): Promise<T3SocketHandle> {
      throw new Error("not used");
    },
  };
  const spoken = () =>
    JSON.parse(calls.find(({ path }) => path === "/api/voice/synthesis/local/stream")!.body) as {
      model: string;
      voice: string;
      language: string;
    };
  return { transport, calls, spoken };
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

describe("T3VoiceClient synthesis and custom-word STT", () => {
  it("picks an installed language-matching synthesis model and fetches audio", async () => {
    const { transport, spoken } = fakeVoiceHost({
      status: { supported: true, state: "ready" },
      models: {
        defaultModel: "kokoro",
        models: [
          {
            id: "kokoro",
            voices: ["af_heart"],
            languages: ["en"],
            install: { state: "installed" },
            recommended: true,
          },
          {
            id: "qwen3-tts",
            voices: ["ru_default"],
            languages: ["ru", "en"],
            install: { state: "installed" },
            recommended: false,
          },
        ],
      },
    });

    const client = new T3VoiceClient(transport);
    const caps = await client.probeCapabilities();
    expect(caps.ttsAvailable).toBe(true);
    expect(caps.localReady).toBe(true);

    const audio = await client.synthesizeSpeechAudio("Привет, готово!");
    expect(audio.mimeType).toBe("audio/mpeg");
    expect(audio.bytes).toEqual(new Uint8Array([0x49, 0x44, 0x33]));

    const parsed = spoken();
    expect(parsed.model).toBe("qwen3-tts");
    expect(parsed.voice).toBe("ru_default");
    expect(parsed.language).toBe("ru");
  });

  it("handles HTML SPA fallback cleanly and selects Russian voice for multilingual models", async () => {
    const htmlTransport: T3Transport = {
      async request() {
        return {
          status: 200,
          headers: { "content-type": "text/html; charset=utf-8" },
          body: new TextEncoder().encode("<!doctype html><html><body>SPA</body></html>"),
        };
      },
      async openWebSocket(): Promise<T3SocketHandle> {
        throw new Error("not used");
      },
    };

    const htmlClient = new T3VoiceClient(htmlTransport);
    const htmlCaps = await htmlClient.probeCapabilities();
    expect(htmlCaps.ttsAvailable).toBe(false);
    await expect(htmlClient.synthesizeSpeechAudio("Привет")).rejects.toThrow(
      /does not expose local voice synthesis/i,
    );

    const multilingual = fakeVoiceHost({
      status: { supported: true, state: "ready" },
      models: {
        defaultModel: "kitten-tts-2",
        models: [
          {
            id: "kitten-tts-2",
            voices: ["Arabic", "English", "Russian", "RussianSpaceControl"],
            languages: ["ar", "en", "ru"],
            install: { state: "installed" },
            recommended: true,
          },
        ],
      },
    });

    const ruClient = new T3VoiceClient(multilingual.transport);
    await ruClient.synthesizeSpeechAudio("Вахтёр на связи!");
    const parsed = multilingual.spoken();
    expect(parsed.language).toBe("ru");
    expect(parsed.voice).toBe("Russian");

    const supertonic = fakeVoiceHost({
      status: { supported: true, state: "ready" },
      models: {
        defaultModel: "kokoro-82m",
        models: [
          {
            id: "supertonic-3",
            voices: ["F1", "F2", "F3", "F4", "F5", "M1", "M2", "M3", "M4", "M5"],
            languages: ["en", "ru"],
            install: { state: "installed" },
            recommended: false,
          },
        ],
      },
    });

    const stClient = new T3VoiceClient(supertonic.transport);
    await stClient.synthesizeSpeechAudio("Готово, приём!");
    const stParsed = supertonic.spoken();
    expect(stParsed.model).toBe("supertonic-3");
    expect(stParsed.voice).toBe("M4");
    expect(stParsed.language).toBe("ru");
  });

  it("reuses cached capabilities on consecutive startLiveStream calls without re-probing", async () => {
    const { transport, calls } = fakeVoiceHost({
      status: { supported: true, state: "ready", supportsStreaming: false },
    });

    const client = new T3VoiceClient(transport);
    const s1 = await client.startLiveStream({
      onReady: () => undefined,
      onTranscript: () => undefined,
      onFinished: () => undefined,
      onError: () => undefined,
    });
    s1.abort();

    const s2 = await client.startLiveStream({
      onReady: () => undefined,
      onTranscript: () => undefined,
      onFinished: () => undefined,
      onError: () => undefined,
    });
    s2.abort();

    expect(calls.filter(({ path }) => path === "/api/voice/status")).toHaveLength(1);
  });
});
