import { VOICE_MAX_CHUNK_BYTES } from "@t3-office/protocol";
import { z } from "zod";
import type { T3HttpResponse, T3SocketHandle, T3Transport } from "./transport.ts";

const TicketResponseSchema = z.object({
  ticket: z.string().min(1),
});

const TranscriptionResultSchema = z.object({
  text: z.string(),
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

const CLOUD_PROVIDERS = ["openai", "xai", "openrouter", "elevenlabs"] as const;
type CloudProvider = (typeof CLOUD_PROVIDERS)[number];

const SYNTHESIS_CLOUD_PROVIDERS = ["elevenlabs", "xai", "openrouter"] as const;
type SynthesisProvider = "local" | (typeof SYNTHESIS_CLOUD_PROVIDERS)[number];

export interface SpeechCustomWordEntry {
  readonly term: string;
  readonly aliases: readonly string[];
}

export interface TranscribePcm16Options {
  readonly language?: string;
  readonly customWords?: readonly SpeechCustomWordEntry[];
  readonly preferLocalOnly?: boolean;
}

interface SynthesisModelInfo {
  readonly id: string;
  readonly voices: readonly string[];
  readonly languages: readonly string[];
  readonly installed: boolean;
  readonly recommended: boolean;
}

interface SynthesisProviderCatalog {
  readonly provider: SynthesisProvider;
  readonly defaultModel: string;
  readonly models: readonly SynthesisModelInfo[];
}

const DEFAULT_SPEECH_OPTIONS = {
  speechLanguage: "auto",
  speechTranslateToEnglish: false,
  speechCustomWords: [] as readonly SpeechCustomWordEntry[],
  speechRemoveFillerWords: true,
  speechSilenceFiltering: true,
};

function detectSpeechLanguageHint(text: string): string {
  if (/[А-Яа-яЁё]/.test(text)) return "ru";
  return "auto";
}

function parseJsonResponse(res: T3HttpResponse): unknown | null {
  const contentType = (res.headers["content-type"] ?? "").toLowerCase();
  if (contentType.includes("text/html")) return null;
  try {
    return JSON.parse(new TextDecoder().decode(res.body));
  } catch {
    return null;
  }
}

function isAudioPayloadResponse(res: T3HttpResponse): boolean {
  if (res.body.byteLength === 0) return false;
  const contentType = (res.headers["content-type"] ?? "").toLowerCase();
  if (contentType.includes("text/html") || contentType.includes("application/json")) {
    return false;
  }
  return true;
}

function pickVoiceForLanguage(voices: readonly string[], language: string): string {
  if (voices.length === 0) return "";
  if (language === "ru") {
    const exact = voices.find((v) => /^(russian|ru(?:[-_]|$))/i.test(v));
    if (exact) return exact;
    const partial = voices.find((v) => /russian/i.test(v));
    if (partial) return partial;
  }
  if (voices.includes("M4")) return "M4";
  return voices[0]!;
}

function parseSynthesisCatalog(
  provider: SynthesisProvider,
  raw: unknown,
): SynthesisProviderCatalog | null {
  if (typeof raw !== "object" || raw === null) return null;
  const rec = raw as Record<string, unknown>;
  if (!Array.isArray(rec.models)) return null;
  const models: SynthesisModelInfo[] = [];
  for (const entry of rec.models) {
    if (typeof entry !== "object" || entry === null) continue;
    const item = entry as Record<string, unknown>;
    if (typeof item.id !== "string" || item.id.length === 0) continue;
    const voices = Array.isArray(item.voices)
      ? item.voices.filter((v): v is string => typeof v === "string" && v.length > 0)
      : [];
    const languages = Array.isArray(item.languages)
      ? item.languages.filter((l): l is string => typeof l === "string" && l.length > 0)
      : [];
    const install =
      typeof item.install === "object" && item.install !== null
        ? (item.install as Record<string, unknown>)
        : null;
    const installed = provider !== "local" || install?.state === "installed";
    models.push({
      id: item.id,
      voices,
      languages,
      installed,
      recommended: item.recommended === true,
    });
  }
  return {
    provider,
    defaultModel: typeof rec.defaultModel === "string" ? rec.defaultModel : "",
    models,
  };
}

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
  readonly localReady: boolean;
  readonly supportsStreaming: boolean;
  readonly supportsStreamPcm16: boolean;
  readonly cloudProviders: readonly CloudProvider[];
}

function pcm16ToFloat32Bytes(pcm16: Uint8Array): Uint8Array {
  const usableBytes = pcm16.byteLength - (pcm16.byteLength % 2);
  const aligned =
    pcm16.byteOffset % 2 === 0
      ? pcm16.subarray(0, usableBytes)
      : Uint8Array.from(pcm16.subarray(0, usableBytes));
  const samples = new Int16Array(aligned.buffer, aligned.byteOffset, usableBytes / 2);
  const floats = new Float32Array(samples.length);
  for (let i = 0; i < samples.length; i += 1) {
    floats[i] = samples[i]! / 32768;
  }
  return new Uint8Array(floats.buffer);
}

function concatBytes(chunks: readonly Uint8Array[]): Uint8Array {
  let total = 0;
  for (const c of chunks) {
    total += c.byteLength;
  }
  const out = new Uint8Array(total);
  let offset = 0;
  for (const c of chunks) {
    out.set(c, offset);
    offset += c.byteLength;
  }
  return out;
}

function encodeSpeechPcmRequest(
  pcm16Chunks: readonly Uint8Array[],
  options?: TranscribePcm16Options,
): Uint8Array {
  const speechOptions = {
    ...DEFAULT_SPEECH_OPTIONS,
    ...(options?.language ? { speechLanguage: options.language } : {}),
    ...(options?.customWords ? { speechCustomWords: options.customWords } : {}),
  };
  const metadata = new TextEncoder().encode(JSON.stringify(speechOptions));
  const float32Audio = pcm16ToFloat32Bytes(concatBytes(pcm16Chunks));
  const body = new Uint8Array(4 + metadata.byteLength + float32Audio.byteLength);
  new DataView(body.buffer).setUint32(0, metadata.byteLength, true);
  body.set(metadata, 4);
  body.set(float32Audio, 4 + metadata.byteLength);
  return body;
}

export class T3VoiceClient {
  readonly #transport: T3Transport;
  #authRejected = false;
  #synthesisCatalogs: SynthesisProviderCatalog[] = [];
  #caps: VoiceCapabilities = {
    speechAvailable: false,
    ttsAvailable: false,
    localReady: false,
    supportsStreaming: false,
    supportsStreamPcm16: false,
    cloudProviders: [],
  };

  constructor(transport: T3Transport) {
    this.#transport = transport;
  }

  async probeCapabilities(): Promise<VoiceCapabilities> {
    let localReady = false;
    let supportsStreaming = false;
    let supportsStreamPcm16 = false;
    let ttsAvailable = false;
    let authRejected = false;
    const cloudProviders: CloudProvider[] = [];

    try {
      const statusRes = await this.#transport.request("GET", "/api/voice/status", {});
      if (statusRes.status === 401 || statusRes.status === 403) {
        authRejected = true;
      }
      if (statusRes.status >= 200 && statusRes.status < 300) {
        const parsed = JSON.parse(new TextDecoder().decode(statusRes.body)) as Record<
          string,
          unknown
        >;
        if (
          parsed.supported !== false &&
          (parsed.state === "ready" || parsed.state === "transcribing" || parsed.ready === true)
        ) {
          localReady = true;
          supportsStreaming =
            parsed.supportsStreaming === true || parsed.supportsStreaming === undefined;
          supportsStreamPcm16 = parsed.supportsStreamPcm16 === true;
        }
      }
    } catch {
      localReady = false;
    }

    const synthesisCatalogs: SynthesisProviderCatalog[] = [];
    const probeSynthesis = async (provider: SynthesisProvider): Promise<void> => {
      try {
        const res = await this.#transport.request(
          "GET",
          `/api/voice/synthesis/${provider}/models`,
          {},
        );
        if (res.status >= 200 && res.status < 300) {
          const parsed = parseJsonResponse(res);
          const catalog = parsed ? parseSynthesisCatalog(provider, parsed) : null;
          if (catalog && catalog.models.some((m) => m.installed)) {
            synthesisCatalogs.push(catalog);
            ttsAvailable = true;
          }
        }
      } catch {
        void 0;
      }
    };

    try {
      const keysRes = await this.#transport.request("GET", "/api/voice/cloud/keys", {});
      if (keysRes.status === 401 || keysRes.status === 403) {
        authRejected = true;
      }
      if (keysRes.status >= 200 && keysRes.status < 300) {
        const keys = JSON.parse(new TextDecoder().decode(keysRes.body)) as Record<string, unknown>;
        for (const provider of CLOUD_PROVIDERS) {
          if (keys[provider] === true) {
            cloudProviders.push(provider);
          }
        }
      }
    } catch {
      void 0;
    }

    await probeSynthesis("local");
    for (const provider of SYNTHESIS_CLOUD_PROVIDERS) {
      if (cloudProviders.includes(provider)) {
        await probeSynthesis(provider);
      }
    }

    this.#synthesisCatalogs = synthesisCatalogs;
    this.#authRejected = authRejected && !localReady && cloudProviders.length === 0;
    this.#caps = {
      speechAvailable: localReady || cloudProviders.length > 0,
      ttsAvailable,
      localReady,
      supportsStreaming,
      supportsStreamPcm16,
      cloudProviders,
    };
    return this.#caps;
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

  async #transcribeBatch(
    pcm16Chunks: readonly Uint8Array[],
    options?: TranscribePcm16Options,
  ): Promise<string> {
    if (pcm16Chunks.length === 0) {
      return "";
    }
    const body = encodeSpeechPcmRequest(pcm16Chunks, options);
    const paths: string[] = [];
    if (this.#caps.localReady) {
      paths.push("/api/voice/transcribe");
    }
    if (!options?.preferLocalOnly) {
      for (const provider of this.#caps.cloudProviders) {
        const suffix =
          provider === "openrouter" ? "?model=openai%2Fwhisper-large-v3-turbo" : "";
        paths.push(`/api/voice/cloud/${provider}/transcribe${suffix}`);
      }
    }

    let lastError = options?.preferLocalOnly
      ? "Local STT is not ready on this T3 Code host (Settings → Voice)."
      : "No STT model or cloud speech key configured in T3 Code (Settings → Voice).";
    for (const path of paths) {
      const res = await this.#transport.request(
        "POST",
        path,
        { "Content-Type": "application/octet-stream" },
        body,
      );
      if (res.status >= 200 && res.status < 300) {
        const parsed = TranscriptionResultSchema.safeParse(
          JSON.parse(new TextDecoder().decode(res.body)),
        );
        if (parsed.success) {
          return parsed.data.text;
        }
      } else {
        const detail = new TextDecoder().decode(res.body).slice(0, 200);
        lastError = `T3 transcribe failed on ${path} (${res.status}): ${detail}`;
      }
    }
    this.#caps = { ...this.#caps, speechAvailable: false };
    throw new Error(lastError);
  }

  async transcribePcm16(pcm16: Uint8Array, options?: TranscribePcm16Options): Promise<string> {
    if (pcm16.byteLength === 0) return "";
    if (!this.#caps.speechAvailable) {
      await this.probeCapabilities();
    }
    return this.#transcribeBatch([pcm16], options);
  }

  async startLiveStream(callbacks: LiveVoiceCallbacks): Promise<ActiveVoiceStream> {
    if (!this.#caps.speechAvailable) {
      await this.probeCapabilities();
    }

    if (!this.#caps.speechAvailable) {
      if (this.#authRejected) {
        throw new Error(
          "Voice input needs a pairing code — open T3 › Unlock voice and paste the link or code from Authorized clients › Create link.",
        );
      }
      throw new Error(
        "No STT model or cloud speech key configured in T3 Code (Settings → Voice).",
      );
    }

    const recordedPcm16: Uint8Array[] = [];

    if (this.#caps.localReady && !this.#caps.supportsStreaming) {
      let aborted = false;
      let finishing = false;
      let totalBytes = 0;
      let lastPreviewBytes = 0;
      let lastPreviewText = "";
      let hasNewSpeech = false;
      let inFlightPreview: Promise<void> | null = null;

      const chunkHasSpeech = (chunk: Uint8Array): boolean => {
        const usable = chunk.byteLength - (chunk.byteLength % 2);
        const view = new DataView(chunk.buffer, chunk.byteOffset, usable);
        for (let i = 0; i < usable; i += 8) {
          const s = view.getInt16(i, true);
          if (s > 260 || s < -260) return true;
        }
        return false;
      };

      const runPreview = () => {
        if (aborted || finishing || inFlightPreview !== null) return;
        if (!hasNewSpeech || totalBytes < 16_000 || totalBytes - lastPreviewBytes < 12_800) {
          return;
        }
        const snapshot = recordedPcm16.slice();
        const snapshotBytes = totalBytes;
        hasNewSpeech = false;
        inFlightPreview = this.#transcribeBatch(snapshot, { preferLocalOnly: true })
          .then((text) => {
            lastPreviewBytes = snapshotBytes;
            const clean = text.trim();
            if (!aborted && !finishing && clean.length > 0) {
              lastPreviewText = clean;
              callbacks.onTranscript("", clean);
            }
          })
          .catch(() => undefined)
          .finally(() => {
            inFlightPreview = null;
          });
      };

      const previewTimer = setInterval(runPreview, 700);
      queueMicrotask(() => callbacks.onReady());

      return {
        feedPcm16(chunk: Uint8Array) {
          if (aborted || finishing) return;
          const copy = Uint8Array.from(chunk);
          recordedPcm16.push(copy);
          totalBytes += copy.byteLength;
          if (!hasNewSpeech && chunkHasSpeech(copy)) {
            hasNewSpeech = true;
          }
        },
        finish: () => {
          if (aborted || finishing) return;
          finishing = true;
          clearInterval(previewTimer);
          void (async () => {
            if (inFlightPreview !== null) {
              await inFlightPreview;
            }
            if (aborted) return;
            if (totalBytes === 0) {
              callbacks.onFinished("");
              return;
            }
            if (totalBytes === lastPreviewBytes && lastPreviewText.length > 0) {
              callbacks.onFinished(lastPreviewText);
              return;
            }
            try {
              const text = await this.#transcribeBatch(recordedPcm16, { preferLocalOnly: true });
              if (!aborted) {
                callbacks.onFinished(text.trim());
              }
            } catch (err) {
              if (!aborted) {
                callbacks.onError(err instanceof Error ? err.message : String(err));
              }
            }
          })();
        },
        abort() {
          aborted = true;
          clearInterval(previewTimer);
        },
      };
    }

    if (!this.#caps.localReady) {
      let aborted = false;
      queueMicrotask(() => callbacks.onReady());

      return {
        feedPcm16(chunk: Uint8Array) {
          if (aborted) return;
          recordedPcm16.push(Uint8Array.from(chunk));
        },
        finish: () => {
          if (aborted) return;
          void this.#transcribeBatch(recordedPcm16)
            .then((text: string) => {
              if (!aborted) callbacks.onFinished(text);
            })
            .catch((err: unknown) => {
              if (!aborted) {
                callbacks.onError(err instanceof Error ? err.message : String(err));
              }
            });
        },
        abort() {
          aborted = true;
        },
      };
    }

    const usePcm16Wire = this.#caps.supportsStreamPcm16;
    const ticket = await this.#mintMediaTicket();
    const socket: T3SocketHandle = await this.#transport.openWebSocket(
      `/ws/voice?wsTicket=${encodeURIComponent(ticket)}`,
      {},
    );

    let ready = false;
    let closed = false;
    let fallbackToBatch = false;
    let finishing = false;
    let finishSent = false;
    let inFlight = 0;
    const pendingChunks: Uint8Array[] = [];
    let totalRecordedBytes = 0;

    const triggerBatchFallback = (originalError: string) => {
      if (closed || fallbackToBatch) return;
      fallbackToBatch = true;
      socket.close(1000, "fallback");
      if (finishing) {
        void this.#transcribeBatch(recordedPcm16)
          .then((text) => {
            if (!closed) {
              closed = true;
              callbacks.onFinished(text);
            }
          })
          .catch((err) => {
            if (!closed) {
              closed = true;
              callbacks.onError(
                err instanceof Error ? `${originalError} (${err.message})` : originalError,
              );
            }
          });
      }
    };

    const pump = () => {
      if (!ready || closed || fallbackToBatch || finishSent) return;
      while (inFlight < 2 && pendingChunks.length > 0) {
        let batch = pendingChunks.shift()!;
        while (
          pendingChunks.length > 0 &&
          batch.byteLength + pendingChunks[0]!.byteLength <= VOICE_MAX_CHUNK_BYTES
        ) {
          batch = concatBytes([batch, pendingChunks.shift()!]);
        }
        inFlight += 1;
        socket.sendBinary(batch);
      }
      if (finishing && pendingChunks.length === 0) {
        finishSent = true;
        socket.sendText(JSON.stringify({ type: "finish" }));
      }
    };

    socket.onMessage((raw) => {
      if (typeof raw !== "string" || closed || fallbackToBatch) {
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
        pump();
        return;
      }
      if (event.type === "update") {
        inFlight = Math.max(0, inFlight - 1);
        if (event.text) {
          callbacks.onTranscript(event.text.committed, event.text.tentative);
        }
        pump();
        return;
      }
      if (event.type === "finished") {
        closed = true;
        callbacks.onFinished(event.text);
        return;
      }
      if (event.type === "error") {
        triggerBatchFallback(event.message);
      }
    });

    socket.onError((err) => {
      triggerBatchFallback(err.message);
    });

    socket.onClose(() => {
      if (!closed && !fallbackToBatch) {
        triggerBatchFallback("T3 voice socket closed unexpectedly.");
      }
    });

    socket.sendText(
      JSON.stringify({
        type: "start",
        options: DEFAULT_SPEECH_OPTIONS,
        ...(usePcm16Wire ? { audioEncoding: "pcm16" } : {}),
      }),
    );

    return {
      feedPcm16(chunk: Uint8Array) {
        if (closed) return;
        const copy = Uint8Array.from(chunk);
        recordedPcm16.push(copy);
        totalRecordedBytes += copy.byteLength;
        if (fallbackToBatch) {
          const seconds = (totalRecordedBytes / 32_000).toFixed(1);
          callbacks.onTranscript("", `[Recording ${seconds}s via T3 STT…]`);
          return;
        }
        const wireBytes = usePcm16Wire ? copy : pcm16ToFloat32Bytes(copy);
        for (let offset = 0; offset < wireBytes.byteLength; offset += VOICE_MAX_CHUNK_BYTES) {
          pendingChunks.push(wireBytes.subarray(offset, offset + VOICE_MAX_CHUNK_BYTES));
        }
        pump();
      },
      finish: () => {
        if (closed) return;
        finishing = true;
        if (fallbackToBatch) {
          callbacks.onTranscript("", "[Transcribing via T3 STT…]");
          void this.#transcribeBatch(recordedPcm16)
            .then((text) => {
              if (!closed) {
                closed = true;
                callbacks.onFinished(text);
              }
            })
            .catch((err) => {
              if (!closed) {
                closed = true;
                callbacks.onError(err instanceof Error ? err.message : String(err));
              }
            });
          return;
        }
        pump();
      },
      abort() {
        if (closed) return;
        closed = true;
        socket.close(1000, "aborted");
      },
    };
  }

  #pickSynthesisTargets(
    language: string,
  ): Array<{ readonly provider: SynthesisProvider; readonly model: string; readonly voice: string }> {
    const targets: Array<{
      readonly provider: SynthesisProvider;
      readonly model: string;
      readonly voice: string;
    }> = [];
    for (const catalog of this.#synthesisCatalogs) {
      const available = catalog.models.filter((m) => m.installed);
      if (available.length === 0) continue;
      const langMatches =
        language !== "auto"
          ? available.filter((m) => m.languages.length === 0 || m.languages.includes(language))
          : available;
      const pool = langMatches.length > 0 ? langMatches : available;
      const picked =
        pool.find((m) => m.id === catalog.defaultModel) ??
        pool.find((m) => m.recommended) ??
        pool[0]!;
      targets.push({
        provider: catalog.provider,
        model: picked.id,
        voice: pickVoiceForLanguage(picked.voices, language),
      });
    }
    if (targets.length === 0) {
      targets.push({ provider: "local", model: "", voice: "" });
    }
    return targets;
  }

  async synthesizeSpeechAudio(text: string): Promise<{ mimeType: string; bytes: Uint8Array }> {
    if (this.#synthesisCatalogs.length === 0) {
      await this.probeCapabilities();
    }
    const language = detectSpeechLanguageHint(text);
    const targets = this.#pickSynthesisTargets(language);
    let lastError = "T3 host has no TTS model or cloud TTS key configured (Settings → Voice).";

    for (const target of targets) {
      const startRes = await this.#transport.request(
        "POST",
        `/api/voice/synthesis/${target.provider}/stream`,
        { "Content-Type": "application/json" },
        new TextEncoder().encode(
          JSON.stringify({
            text,
            model: target.model,
            voice: target.voice,
            speed: 1,
            language,
          }),
        ),
      );
      if (startRes.status < 200 || startRes.status >= 300) {
        const detail = new TextDecoder().decode(startRes.body).slice(0, 200);
        lastError = `T3 ${target.provider} synthesis unavailable (${startRes.status}): ${detail}`;
        continue;
      }
      const parsedStart = parseJsonResponse(startRes);
      if (typeof parsedStart !== "object" || parsedStart === null) {
        lastError = `T3 host does not expose ${target.provider} voice synthesis (Settings → Voice).`;
        continue;
      }
      const payload = parsedStart as {
        token?: unknown;
        streamId?: unknown;
      };
      const token =
        typeof payload.token === "string" && payload.token.length > 0
          ? payload.token
          : typeof payload.streamId === "string" && payload.streamId.length > 0
            ? payload.streamId
            : null;
      if (!token) {
        lastError = `T3 ${target.provider} synthesis did not return stream token`;
        continue;
      }
      const audioRes = await this.#transport.request(
        "GET",
        `/api/voice/synthesis/audio?token=${encodeURIComponent(token)}`,
        {},
      );
      if (audioRes.status < 200 || audioRes.status >= 300 || !isAudioPayloadResponse(audioRes)) {
        lastError = `T3 ${target.provider} synthesis audio fetch failed (${audioRes.status})`;
        continue;
      }
      return {
        mimeType: audioRes.headers["content-type"] ?? "audio/mpeg",
        bytes: audioRes.body,
      };
    }

    throw new Error(lastError);
  }
}
