import { z } from "zod";
import type { T3SocketHandle, T3Transport } from "./transport.ts";

const TicketResponseSchema = z.object({
  ticket: z.string().min(1),
});

const SpeechStreamEventSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("ready") }),
  z.object({
    type: z.literal("update"),
    revision: z.number(),
    text: z
      .object({
        committed: z.string(),
        tentative: z.string(),
      })
      .nullable(),
  }),
  z.object({ type: z.literal("finished"), text: z.string() }),
  z.object({ type: z.literal("error"), message: z.string() }),
]);

export interface LiveVoiceCallbacks {
  onReady(): void;
  onTranscript(committed: string, tentative: string): void;
  onFinished(text: string): void;
  onError(message: string): void;
}

export interface ActiveVoiceStream {
  feedPcm16(chunk: Uint8Array): void;
  finish(): void;
  abort(): void;
}

export interface VoiceCapabilities {
  readonly speechAvailable: boolean;
  readonly ttsAvailable: boolean;
}

export class T3VoiceClient {
  readonly #transport: T3Transport;

  constructor(transport: T3Transport) {
    this.#transport = transport;
  }

  async probeCapabilities(): Promise<VoiceCapabilities> {
    let speechAvailable = false;
    let ttsAvailable = false;
    try {
      const statusRes = await this.#transport.request("GET", "/api/voice/status", {});
      if (statusRes.status >= 200 && statusRes.status < 300) {
        const parsed = JSON.parse(new TextDecoder().decode(statusRes.body)) as Record<
          string,
          unknown
        >;
        if (parsed.state === "ready" || parsed.ready === true || parsed.available === true) {
          speechAvailable = true;
        }
      }
    } catch {
      speechAvailable = false;
    }
    try {
      const keysRes = await this.#transport.request("GET", "/api/voice/cloud/keys", {});
      if (keysRes.status >= 200 && keysRes.status < 300) {
        const keys = JSON.parse(new TextDecoder().decode(keysRes.body)) as Record<string, unknown>;
        if (Object.values(keys).some((v) => v === true)) {
          speechAvailable = true;
          ttsAvailable = true;
        }
      }
    } catch {
      // ignore probe error
    }
    try {
      const ttsRes = await this.#transport.request(
        "GET",
        "/api/voice/synthesis/local/models",
        {},
      );
      if (ttsRes.status >= 200 && ttsRes.status < 300) {
        ttsAvailable = true;
      }
    } catch {
      // ignore probe error
    }
    return { speechAvailable, ttsAvailable };
  }

  async #mintMediaTicket(): Promise<string> {
    const res = await this.#transport.request("POST", "/api/auth/websocket-ticket/media", {});
    if (res.status < 200 || res.status >= 300) {
      const fallback = await this.#transport.request("POST", "/api/auth/websocket-ticket", {});
      if (fallback.status < 200 || fallback.status >= 300) {
        throw new Error(`Failed to mint T3 media ticket (${fallback.status})`);
      }
      return TicketResponseSchema.parse(JSON.parse(new TextDecoder().decode(fallback.body))).ticket;
    }
    return TicketResponseSchema.parse(JSON.parse(new TextDecoder().decode(res.body))).ticket;
  }

  async startLiveStream(callbacks: LiveVoiceCallbacks): Promise<ActiveVoiceStream> {
    const ticket = await this.#mintMediaTicket();
    const socket: T3SocketHandle = await this.#transport.openWebSocket(
      `/ws/voice?ticket=${encodeURIComponent(ticket)}`,
      {},
    );

    let ready = false;
    let closed = false;
    const queuedChunks: Uint8Array[] = [];
    let finishQueued = false;

    socket.onMessage((raw) => {
      if (typeof raw !== "string") {
        return;
      }
      const parsed = SpeechStreamEventSchema.safeParse(JSON.parse(raw));
      if (!parsed.success) {
        return;
      }
      const event = parsed.data;
      if (event.type === "ready") {
        ready = true;
        callbacks.onReady();
        for (const chunk of queuedChunks) {
          socket.sendBinary(chunk);
        }
        queuedChunks.length = 0;
        if (finishQueued) {
          socket.sendText(JSON.stringify({ type: "finish" }));
        }
        return;
      }
      if (event.type === "update") {
        if (event.text) {
          callbacks.onTranscript(event.text.committed, event.text.tentative);
        }
        return;
      }
      if (event.type === "finished") {
        closed = true;
        callbacks.onFinished(event.text);
        return;
      }
      if (event.type === "error") {
        closed = true;
        callbacks.onError(event.message);
      }
    });

    socket.onError((err) => {
      if (!closed) {
        closed = true;
        callbacks.onError(err.message);
      }
    });

    socket.onClose(() => {
      closed = true;
    });

    socket.sendText(
      JSON.stringify({
        type: "start",
        options: {
          speechLanguage: "auto",
          speechTranslateToEnglish: false,
          speechCustomWords: [],
          speechRemoveFillerWords: true,
          speechSilenceFiltering: true,
        },
        audioEncoding: "pcm16",
        partialText: true,
      }),
    );

    return {
      feedPcm16(chunk: Uint8Array) {
        if (closed) return;
        if (!ready) {
          queuedChunks.push(chunk);
          return;
        }
        socket.sendBinary(chunk);
      },
      finish() {
        if (closed) return;
        if (!ready) {
          finishQueued = true;
          return;
        }
        socket.sendText(JSON.stringify({ type: "finish" }));
      },
      abort() {
        if (closed) return;
        closed = true;
        socket.close(1000, "aborted");
      },
    };
  }

  async synthesizeSpeechAudio(text: string): Promise<{ mimeType: string; bytes: Uint8Array }> {
    const startRes = await this.#transport.request(
      "POST",
      "/api/voice/synthesis/local/stream",
      { "Content-Type": "application/json" },
      new TextEncoder().encode(
        JSON.stringify({
          text,
          model: "",
          voice: "",
          speed: 1,
          language: "auto",
        }),
      ),
    );
    if (startRes.status < 200 || startRes.status >= 300) {
      throw new Error(`T3 synthesis unavailable (${startRes.status})`);
    }
    const payload = JSON.parse(new TextDecoder().decode(startRes.body)) as {
      token?: string;
      streamId?: string;
    };
    const token = payload.token ?? payload.streamId;
    if (!token) {
      throw new Error("T3 synthesis did not return stream token");
    }
    const audioRes = await this.#transport.request(
      "GET",
      `/api/voice/synthesis/audio?token=${encodeURIComponent(token)}`,
      {},
    );
    if (audioRes.status < 200 || audioRes.status >= 300) {
      throw new Error(`T3 synthesis audio fetch failed (${audioRes.status})`);
    }
    return {
      mimeType: audioRes.headers["content-type"] ?? "audio/mpeg",
      bytes: audioRes.body,
    };
  }
}
