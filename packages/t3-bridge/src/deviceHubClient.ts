import { spawn, type ChildProcessWithoutNullStreams } from "node:child_process";
import { z } from "zod";
import type { T3SocketHandle, T3Transport } from "./transport.ts";

const TicketResponseSchema = z.object({
  ticket: z.string().min(1),
});

export const DevicePlatformSchema = z.enum(["ios", "android"]);
export type DeviceHubPlatform = z.infer<typeof DevicePlatformSchema>;

export const DeviceOrientationSchema = z.enum([
  "portrait",
  "landscape_left",
  "portrait_upside_down",
  "landscape_right",
]);
export type DeviceOrientation = z.infer<typeof DeviceOrientationSchema>;

export const DeviceControlActionSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("home") }),
  z.object({ type: z.literal("back") }),
  z.object({ type: z.literal("recents") }),
  z.object({
    type: z.literal("rotate"),
    orientation: DeviceOrientationSchema.optional(),
  }),
  z.object({ type: z.literal("setAppearance"), value: z.enum(["dark", "light"]) }),
  z.object({ type: z.literal("typeText"), text: z.string().min(1).max(2000) }),
  z.object({ type: z.literal("openUrl"), url: z.string().min(1).max(4096) }),
  z.object({
    type: z.literal("tap"),
    x: z.number().min(0).max(1),
    y: z.number().min(0).max(1),
  }),
  z.object({
    type: z.literal("swipe"),
    x1: z.number().min(0).max(1),
    y1: z.number().min(0).max(1),
    x2: z.number().min(0).max(1),
    y2: z.number().min(0).max(1),
    durationMs: z.number().int().min(40).max(2000).optional(),
  }),
  z.object({ type: z.literal("shutdown") }),
]);
export type DeviceControlAction = z.infer<typeof DeviceControlActionSchema>;

export interface DeviceStreamParams {
  readonly platform: DeviceHubPlatform;
  readonly deviceId: string;
  readonly hostId?: string;
  readonly baseUrl?: string;
  readonly signal?: AbortSignal;
}

export interface DeviceScreenshotParams {
  readonly platform: DeviceHubPlatform;
  readonly deviceId: string;
  readonly hostId?: string;
  readonly baseUrl?: string;
}

export interface DeviceActionParams {
  readonly hostId?: string;
  readonly deviceId: string;
  readonly platform: DeviceHubPlatform;
  readonly action: DeviceControlAction;
}

export interface DeviceActionResult {
  readonly ok: boolean;
  readonly detail?: string;
}

export class DeviceHubError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "DeviceHubError";
    this.status = status;
  }
}

const DEVICE_HUB_PREFIX = "/api/device-hub";
const MJPEG_BOUNDARY = "frame";
const SEMU_MAGIC = 0x53454d55;
const SEMU_HEADER_BYTES = 16;
const ANDROID_MAX_TEXT_BYTES = 300;
const ANDROID_MAX_TEXT_CHUNKS = 64;
const INPUT_POOL_IDLE_MS = 45_000;
const IOS_MSG_TOUCH = 0x03;
const IOS_MSG_BUTTON = 0x04;
const IOS_MSG_KEY = 0x06;
const IOS_MSG_ORIENTATION = 0x07;
const IOS_TAG_INPUT_ADMITTED = 0x83;
const HID_SHIFT_LEFT = 0xe1;

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

const IOS_CHAR_TO_HID: Readonly<Record<string, { readonly usage: number; readonly shift?: boolean }>> = {
  " ": { usage: 0x2c },
  "\n": { usage: 0x28 },
  "\r": { usage: 0x28 },
  "\t": { usage: 0x2b },
  "-": { usage: 0x2d },
  "_": { usage: 0x2d, shift: true },
  "=": { usage: 0x2e },
  "+": { usage: 0x2e, shift: true },
  "[": { usage: 0x2f },
  "{": { usage: 0x2f, shift: true },
  "]": { usage: 0x30 },
  "}": { usage: 0x30, shift: true },
  "\\": { usage: 0x31 },
  "|": { usage: 0x31, shift: true },
  ";": { usage: 0x33 },
  ":": { usage: 0x33, shift: true },
  "'": { usage: 0x34 },
  "\"": { usage: 0x34, shift: true },
  "`": { usage: 0x35 },
  "~": { usage: 0x35, shift: true },
  ",": { usage: 0x36 },
  "<": { usage: 0x36, shift: true },
  ".": { usage: 0x37 },
  ">": { usage: 0x37, shift: true },
  "/": { usage: 0x38 },
  "?": { usage: 0x38, shift: true },
  "!": { usage: 0x1e, shift: true },
  "@": { usage: 0x1f, shift: true },
  "#": { usage: 0x20, shift: true },
  "$": { usage: 0x21, shift: true },
  "%": { usage: 0x22, shift: true },
  "^": { usage: 0x23, shift: true },
  "&": { usage: 0x24, shift: true },
  "*": { usage: 0x25, shift: true },
  "(": { usage: 0x26, shift: true },
  ")": { usage: 0x27, shift: true },
};

function hidForChar(ch: string): { readonly usage: number; readonly shift: boolean } | null {
  const code = ch.charCodeAt(0);
  if (code >= 97 && code <= 122) {
    return { usage: 0x04 + (code - 97), shift: false };
  }
  if (code >= 65 && code <= 90) {
    return { usage: 0x04 + (code - 65), shift: true };
  }
  if (code >= 49 && code <= 57) {
    return { usage: 0x1e + (code - 49), shift: false };
  }
  if (code === 48) {
    return { usage: 0x27, shift: false };
  }
  const mapped = IOS_CHAR_TO_HID[ch];
  if (!mapped) return null;
  return { usage: mapped.usage, shift: mapped.shift === true };
}

function taggedJson(tag: number, payload: unknown): Uint8Array {
  const json = textEncoder.encode(JSON.stringify(payload));
  const out = new Uint8Array(1 + json.length);
  out[0] = tag;
  out.set(json, 1);
  return out;
}

function parseSemuPayload(raw: Uint8Array): Uint8Array {
  if (raw.byteLength > SEMU_HEADER_BYTES) {
    const view = new DataView(raw.buffer, raw.byteOffset, SEMU_HEADER_BYTES);
    if (view.getUint32(0, false) === SEMU_MAGIC && view.getUint8(4) === 1) {
      return raw.subarray(SEMU_HEADER_BYTES);
    }
  }
  return raw;
}

function utf8ByteLength(codePoint: number): number {
  if (codePoint <= 0x7f) return 1;
  if (codePoint <= 0x7ff) return 2;
  if (codePoint <= 0xffff) return 3;
  return 4;
}

function chunkUtf8Text(text: string): string[] {
  const chunks: string[] = [];
  let chunk = "";
  let chunkBytes = 0;
  for (const character of text) {
    const codePoint = character.codePointAt(0);
    if (codePoint === undefined) continue;
    const characterBytes = utf8ByteLength(codePoint);
    if (chunkBytes + characterBytes > ANDROID_MAX_TEXT_BYTES) {
      chunks.push(chunk);
      if (chunks.length >= ANDROID_MAX_TEXT_CHUNKS) return chunks;
      chunk = "";
      chunkBytes = 0;
    }
    chunk += character;
    chunkBytes += characterBytes;
  }
  if (chunk.length > 0) {
    chunks.push(chunk);
  }
  return chunks;
}

function encodeMultipartFrame(bytes: Uint8Array, contentType: string): Uint8Array {
  const header = textEncoder.encode(
    `--${MJPEG_BOUNDARY}\r\nContent-Type: ${contentType}\r\nContent-Length: ${bytes.byteLength}\r\n\r\n`,
  );
  const trailer = textEncoder.encode("\r\n");
  const out = new Uint8Array(header.byteLength + bytes.byteLength + trailer.byteLength);
  out.set(header, 0);
  out.set(bytes, header.byteLength);
  out.set(trailer, header.byteLength + bytes.byteLength);
  return out;
}

function normalizeHostId(hostId?: string): string | undefined {
  const trimmed = hostId?.trim();
  return trimmed && trimmed.length > 0 ? trimmed : undefined;
}

function buildHubQuery(params: {
  readonly ticket: string;
  readonly hostId?: string;
  readonly extra?: Readonly<Record<string, string>>;
}): string {
  const qs = new URLSearchParams();
  if (params.extra) {
    for (const [key, value] of Object.entries(params.extra)) {
      qs.set(key, value);
    }
  }
  qs.set("wsTicket", params.ticket);
  const normalizedHostId = normalizeHostId(params.hostId);
  if (normalizedHostId) {
    qs.set("hostId", normalizedHostId);
  }
  return qs.toString();
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

function clampUnit(value: number): number {
  if (!Number.isFinite(value)) return 0.5;
  return Math.min(1, Math.max(0, value));
}

function extractFirstJpegFrame(buffer: Uint8Array): Uint8Array | null {
  let start = -1;
  for (let i = 0; i + 1 < buffer.byteLength; i += 1) {
    if (buffer[i] === 0xff && buffer[i + 1] === 0xd8) {
      start = i;
      break;
    }
  }
  if (start < 0) return null;
  for (let i = start + 2; i + 1 < buffer.byteLength; i += 1) {
    if (buffer[i] === 0xff && buffer[i + 1] === 0xd9) {
      return buffer.slice(start, i + 2);
    }
  }
  return null;
}

function extractErrorMessageFromExit(exit: Record<string, unknown> | undefined): string {
  if (!exit) return "Device RPC request failed";
  const cause = exit.cause as Record<string, unknown> | undefined;
  const failures = Array.isArray(cause?.failures) ? cause.failures : [];
  for (const item of failures) {
    if (typeof item !== "object" || item === null) continue;
    const rec = item as Record<string, unknown>;
    const err = rec.error as Record<string, unknown> | undefined;
    if (typeof err?.reason === "string" && err.reason.length > 0) return err.reason;
    if (typeof err?.message === "string" && err.message.length > 0) return err.message;
  }
  if (typeof cause?.message === "string" && cause.message.length > 0) return cause.message;
  return "Device RPC request rejected";
}

interface PooledInputSocket {
  readonly socket: T3SocketHandle;
  readonly ready: Promise<void>;
  closed: boolean;
  timer: ReturnType<typeof setTimeout>;
}

export class T3DeviceHubClient {
  readonly #transport: T3Transport;
  readonly #baseUrl: string | null;
  readonly #inputSockets = new Map<string, PooledInputSocket>();

  constructor(transport: T3Transport, baseUrl?: string) {
    this.#transport = transport;
    const trimmed = baseUrl?.trim().replace(/\/+$/, "");
    this.#baseUrl = trimmed && trimmed.length > 0 ? trimmed : null;
  }

  async #mintTicket(use: "media" | "rpc"): Promise<string> {
    const res = await this.#transport.request("POST", `/api/auth/websocket-ticket/${use}`, {});
    if (res.status >= 200 && res.status < 300) {
      return TicketResponseSchema.parse(JSON.parse(textDecoder.decode(res.body))).ticket;
    }
    if (res.status === 401 || res.status === 403) {
      throw new DeviceHubError(`Unauthorized to mint T3 ${use} ticket (${res.status})`, res.status);
    }
    if (res.status !== 404) {
      throw new DeviceHubError(`Failed to mint T3 ${use} ticket (${res.status})`, res.status);
    }
    const fallback = await this.#transport.request("POST", "/api/auth/websocket-ticket", {});
    if (fallback.status === 401 || fallback.status === 403) {
      throw new DeviceHubError(
        `Unauthorized to mint T3 ${use} ticket (${fallback.status})`,
        fallback.status,
      );
    }
    if (fallback.status < 200 || fallback.status >= 300) {
      throw new DeviceHubError(
        `Failed to mint T3 ${use} ticket (${fallback.status})`,
        fallback.status,
      );
    }
    return TicketResponseSchema.parse(JSON.parse(textDecoder.decode(fallback.body))).ticket;
  }

  mintMediaTicket(): Promise<string> {
    return this.#mintTicket("media");
  }

  async openMjpegStream(params: DeviceStreamParams): Promise<Response> {
    const ticket = await this.mintMediaTicket();
    const hostId = normalizeHostId(params.hostId);
    const resolvedBaseUrl = (params.baseUrl?.trim().replace(/\/+$/, "") || this.#baseUrl) ?? null;

    if (params.platform === "ios") {
      if (resolvedBaseUrl) {
        const qs = buildHubQuery({ ticket, hostId });
        const url = `${resolvedBaseUrl}${DEVICE_HUB_PREFIX}/vendor/serve-sim/helper/${encodeURIComponent(params.deviceId)}/stream.mjpeg?${qs}`;
        const response = await fetch(url, {
          headers: { "User-Agent": "t3-office/1.0" },
          signal: params.signal,
        });
        if (response.status === 401 || response.status === 403) {
          await response.body?.cancel().catch(() => undefined);
          throw new DeviceHubError(`Unauthorized device stream (${response.status})`, response.status);
        }
        if (!response.ok || !response.body) {
          await response.body?.cancel().catch(() => undefined);
          throw new DeviceHubError(`Device stream failed (${response.status})`, response.status);
        }
        return response;
      }
      return this.#createScreenshotMjpegStream({
        platform: "ios",
        deviceId: params.deviceId,
        hostId,
        signal: params.signal,
      });
    }

    return this.#openAndroidMjpegStream({
      deviceId: params.deviceId,
      hostId,
      ticket,
      signal: params.signal,
    });
  }

  async #openAndroidMjpegStream(params: {
    readonly deviceId: string;
    readonly hostId?: string;
    readonly ticket: string;
    readonly signal?: AbortSignal;
  }): Promise<Response> {
    const qs = buildHubQuery({
      ticket: params.ticket,
      hostId: params.hostId,
      extra: { device: params.deviceId, "frame-meta": "1" },
    });
    const wsPath = `${DEVICE_HUB_PREFIX}/vendor/serve-emu/ws?${qs}`;

    let socket: T3SocketHandle;
    try {
      socket = await this.#transport.openWebSocket(wsPath, {});
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      if (/\b(401|403)\b/.test(message)) {
        throw new DeviceHubError(message, message.includes("403") ? 403 : 401);
      }
      return this.#createScreenshotMjpegStream({
        platform: "android",
        deviceId: params.deviceId,
        hostId: params.hostId,
        signal: params.signal,
      });
    }

    let ffmpeg: ChildProcessWithoutNullStreams;
    try {
      ffmpeg = spawn(
        "ffmpeg",
        [
          "-loglevel",
          "error",
          "-flags",
          "low_delay",
          "-probesize",
          "4096",
          "-analyzeduration",
          "10000",
          "-f",
          "h264",
          "-i",
          "pipe:0",
          "-fps_mode",
          "passthrough",
          "-c:v",
          "mjpeg",
          "-strict",
          "unofficial",
          "-q:v",
          "5",
          "-f",
          "image2pipe",
          "-vcodec",
          "mjpeg",
          "-flush_packets",
          "1",
          "pipe:1",
        ],
        { stdio: ["pipe", "pipe", "pipe"] },
      );
    } catch {
      socket.close(1000, "no ffmpeg");
      return this.#createScreenshotMjpegStream({
        platform: "android",
        deviceId: params.deviceId,
        hostId: params.hostId,
        signal: params.signal,
      });
    }

    const stream = new ReadableStream<Uint8Array>({
      start: (controller) => {
        let closed = false;
        let receivedAnyFrame = false;
        let pendingBuffer: Uint8Array = new Uint8Array(0);
        let lastFramePart: Uint8Array | null = null;
        let stillFrameTimer: ReturnType<typeof setTimeout> | null = null;
        let keyframeNudgeTimer: ReturnType<typeof setTimeout> | null = null;

        const clearTimers = () => {
          if (stillFrameTimer !== null) {
            clearTimeout(stillFrameTimer);
            stillFrameTimer = null;
          }
          if (keyframeNudgeTimer !== null) {
            clearTimeout(keyframeNudgeTimer);
            keyframeNudgeTimer = null;
          }
        };

        const cleanup = () => {
          if (closed) return;
          closed = true;
          clearTimers();
          if (params.signal) {
            params.signal.removeEventListener("abort", onAbort);
          }
          socket.close(1000, "stream closed");
          try {
            ffmpeg.stdin.end();
          } catch {
            void 0;
          }
          try {
            ffmpeg.kill("SIGTERM");
          } catch {
            void 0;
          }
          setTimeout(() => {
            if (ffmpeg.exitCode === null) {
              try {
                ffmpeg.kill("SIGKILL");
              } catch {
                void 0;
              }
            }
          }, 500);
          try {
            controller.close();
          } catch {
            void 0;
          }
        };

        const onAbort = () => {
          cleanup();
        };

        if (params.signal) {
          if (params.signal.aborted) {
            cleanup();
            return;
          }
          params.signal.addEventListener("abort", onAbort, { once: true });
        }

        const emitFrame = (bytes: Uint8Array, contentType: string) => {
          if (closed) return;
          receivedAnyFrame = true;
          const part = encodeMultipartFrame(bytes, contentType);
          lastFramePart = part;
          try {
            controller.enqueue(part);
          } catch {
            cleanup();
            return;
          }
          if (stillFrameTimer !== null) {
            clearTimeout(stillFrameTimer);
          }
          stillFrameTimer = setTimeout(() => {
            stillFrameTimer = null;
            if (closed || !lastFramePart) return;
            try {
              controller.enqueue(lastFramePart);
            } catch {
              cleanup();
            }
          }, 120);
        };

        const drainJpegs = (chunk: Uint8Array) => {
          const combined = new Uint8Array(pendingBuffer.byteLength + chunk.byteLength);
          combined.set(pendingBuffer, 0);
          combined.set(chunk, pendingBuffer.byteLength);
          let scanFrom = 0;

          while (scanFrom + 3 < combined.byteLength) {
            let soi = -1;
            for (let i = scanFrom; i + 1 < combined.byteLength; i += 1) {
              if (combined[i] === 0xff && combined[i + 1] === 0xd8) {
                soi = i;
                break;
              }
            }
            if (soi < 0) {
              pendingBuffer = new Uint8Array(0);
              return;
            }
            let eoi = -1;
            for (let i = soi + 2; i + 1 < combined.byteLength; i += 1) {
              if (combined[i] === 0xff && combined[i + 1] === 0xd9) {
                eoi = i + 2;
                break;
              }
            }
            if (eoi < 0) {
              pendingBuffer = combined.slice(soi);
              return;
            }
            emitFrame(combined.slice(soi, eoi), "image/jpeg");
            scanFrom = eoi;
          }

          pendingBuffer = scanFrom < combined.byteLength ? combined.slice(scanFrom) : new Uint8Array(0);
        };

        ffmpeg.stdout.on("data", (chunk: Buffer) => {
          if (closed) return;
          drainJpegs(new Uint8Array(chunk.buffer, chunk.byteOffset, chunk.byteLength));
        });

        ffmpeg.stdin.on("error", () => {
          void 0;
        });

        let fallbackStarted = false;
        const startScreenshotFallback = () => {
          if (closed || fallbackStarted) return;
          fallbackStarted = true;
          clearTimers();
          socket.close(1000, "screenshot fallback");
          try {
            ffmpeg.stdin.end();
          } catch {
            void 0;
          }
          void (async () => {
            let failures = 0;
            while (!closed) {
              try {
                const shot = await this.captureScreenshot({
                  platform: "android",
                  deviceId: params.deviceId,
                  hostId: params.hostId,
                });
                if (closed) break;
                failures = 0;
                emitFrame(shot.bytes, shot.contentType);
              } catch (err) {
                if (err instanceof DeviceHubError && (err.status === 401 || err.status === 403)) {
                  break;
                }
                failures += 1;
                if (failures >= 5) break;
              }
              await sleep(220);
            }
            cleanup();
          })();
        };

        ffmpeg.on("error", () => {
          if (!receivedAnyFrame) {
            startScreenshotFallback();
            return;
          }
          cleanup();
        });

        ffmpeg.on("close", () => {
          if (!receivedAnyFrame && !fallbackStarted) {
            startScreenshotFallback();
            return;
          }
          if (!fallbackStarted) {
            cleanup();
          }
        });

        socket.onMessage((raw) => {
          if (closed || fallbackStarted) return;
          if (typeof raw === "string") {
            try {
              const parsed = JSON.parse(raw) as { type?: unknown };
              if (parsed.type === "video-session") {
                socket.sendText(JSON.stringify({ type: "reset-video", ack: false }));
              }
            } catch {
              void 0;
            }
            return;
          }
          const h264 = parseSemuPayload(raw);
          if (h264.byteLength === 0 || ffmpeg.stdin.destroyed) return;
          try {
            ffmpeg.stdin.write(Buffer.from(h264.buffer, h264.byteOffset, h264.byteLength));
          } catch {
            cleanup();
          }
        });

        socket.onClose(() => {
          if (!fallbackStarted) {
            cleanup();
          }
        });

        socket.onError(() => {
          if (!fallbackStarted) {
            cleanup();
          }
        });

        socket.sendText(JSON.stringify({ type: "reset-video", ack: false }));

        keyframeNudgeTimer = setTimeout(() => {
          keyframeNudgeTimer = null;
          if (closed || receivedAnyFrame) return;
          socket.sendText(JSON.stringify({ type: "reset-video", ack: false }));
          void this.captureScreenshot({
            platform: "android",
            deviceId: params.deviceId,
            hostId: params.hostId,
          })
            .then((shot) => {
              if (!closed && !receivedAnyFrame) {
                emitFrame(shot.bytes, shot.contentType);
              }
            })
            .catch(() => undefined);
        }, 1200);
      },
      cancel: () => {
        socket.close(1000, "cancelled");
        try {
          ffmpeg.stdin.end();
        } catch {
          void 0;
        }
        try {
          ffmpeg.kill("SIGTERM");
        } catch {
          void 0;
        }
      },
    });

    return new Response(stream, {
      status: 200,
      headers: {
        "content-type": `multipart/x-mixed-replace; boundary=${MJPEG_BOUNDARY}`,
        "cache-control": "no-store, no-transform",
      },
    });
  }

  #createScreenshotMjpegStream(params: {
    readonly platform: DeviceHubPlatform;
    readonly deviceId: string;
    readonly hostId?: string;
    readonly signal?: AbortSignal;
  }): Response {
    let cancelled = false;
    const stream = new ReadableStream<Uint8Array>({
      start: (controller) => {
        const onAbort = () => {
          cancelled = true;
          try {
            controller.close();
          } catch {
            void 0;
          }
        };
        if (params.signal) {
          if (params.signal.aborted) {
            onAbort();
            return;
          }
          params.signal.addEventListener("abort", onAbort, { once: true });
        }

        void (async () => {
          let consecutiveFailures = 0;
          let sentFirst = false;
          while (!cancelled) {
            try {
              const shot = await this.captureScreenshot({
                platform: params.platform,
                deviceId: params.deviceId,
                hostId: params.hostId,
              });
              if (cancelled) break;
              consecutiveFailures = 0;
              const part = encodeMultipartFrame(shot.bytes, shot.contentType);
              controller.enqueue(part);
              if (!sentFirst) {
                sentFirst = true;
                controller.enqueue(part);
              }
            } catch (err) {
              if (err instanceof DeviceHubError && (err.status === 401 || err.status === 403)) {
                break;
              }
              consecutiveFailures += 1;
              if (consecutiveFailures >= 5) {
                break;
              }
            }
            await sleep(220);
          }
          if (params.signal) {
            params.signal.removeEventListener("abort", onAbort);
          }
          if (!cancelled) {
            cancelled = true;
            try {
              controller.close();
            } catch {
              void 0;
            }
          }
        })();
      },
      cancel: () => {
        cancelled = true;
      },
    });

    return new Response(stream, {
      status: 200,
      headers: {
        "content-type": `multipart/x-mixed-replace; boundary=${MJPEG_BOUNDARY}`,
        "cache-control": "no-store, no-transform",
      },
    });
  }

  async captureScreenshot(
    params: DeviceScreenshotParams,
  ): Promise<{ readonly bytes: Uint8Array; readonly contentType: string }> {
    const ticket = await this.mintMediaTicket();
    const hostId = normalizeHostId(params.hostId);
    const vendor = params.platform === "ios" ? "serve-sim" : "serve-emu";
    const qs = buildHubQuery({
      ticket,
      hostId,
      extra: { device: params.deviceId },
    });
    const path = `${DEVICE_HUB_PREFIX}/vendor/${vendor}/api/screenshot?${qs}`;
    const res = await this.#transport.request("POST", path, {});
    if (res.status === 401 || res.status === 403) {
      throw new DeviceHubError(`Unauthorized device screenshot (${res.status})`, res.status);
    }
    if (res.status >= 200 && res.status < 300 && res.body.byteLength > 0) {
      return {
        bytes: res.body,
        contentType: res.headers["content-type"] ?? "image/png",
      };
    }

    const resolvedBaseUrl = (params.baseUrl?.trim().replace(/\/+$/, "") || this.#baseUrl) ?? null;
    if (params.platform === "ios" && resolvedBaseUrl) {
      const mjpegQs = buildHubQuery({ ticket, hostId });
      const url = `${resolvedBaseUrl}${DEVICE_HUB_PREFIX}/vendor/serve-sim/helper/${encodeURIComponent(params.deviceId)}/stream.mjpeg?${mjpegQs}`;
      const abort = new AbortController();
      const timeout = setTimeout(() => abort.abort(), 8_000);
      try {
        const response = await fetch(url, {
          headers: { "User-Agent": "t3-office/1.0" },
          signal: abort.signal,
        });
        if (response.status === 401 || response.status === 403) {
          throw new DeviceHubError(`Unauthorized device stream (${response.status})`, response.status);
        }
        if (response.ok && response.body) {
          const reader = response.body.getReader();
          const chunks: Uint8Array[] = [];
          let totalBytes = 0;
          while (totalBytes < 4 * 1024 * 1024) {
            const { done, value } = await reader.read();
            if (done || !value) break;
            chunks.push(value);
            totalBytes += value.byteLength;
            const merged = new Uint8Array(totalBytes);
            let offset = 0;
            for (const c of chunks) {
              merged.set(c, offset);
              offset += c.byteLength;
            }
            const frame = extractFirstJpegFrame(merged);
            if (frame) {
              await reader.cancel().catch(() => undefined);
              return { bytes: frame, contentType: "image/jpeg" };
            }
          }
          await reader.cancel().catch(() => undefined);
        }
      } finally {
        clearTimeout(timeout);
        abort.abort();
      }
    }

    throw new DeviceHubError(`Device screenshot failed (${res.status})`, res.status || 502);
  }

  async #getInputSocket(
    platform: DeviceHubPlatform,
    deviceId: string,
    hostId?: string,
  ): Promise<T3SocketHandle> {
    const normalizedHostId = normalizeHostId(hostId);
    const key = `${normalizedHostId ?? "local"}:${platform}:${deviceId}`;
    const existing = this.#inputSockets.get(key);
    if (existing && !existing.closed) {
      clearTimeout(existing.timer);
      existing.timer = setTimeout(() => this.#evictInputSocket(key), INPUT_POOL_IDLE_MS);
      await existing.ready;
      return existing.socket;
    }

    const ticket = await this.mintMediaTicket();
    const qs =
      platform === "ios"
        ? buildHubQuery({ ticket, hostId: normalizedHostId, extra: { device: deviceId } })
        : buildHubQuery({
            ticket,
            hostId: normalizedHostId,
            extra: { device: deviceId, video: "0" },
          });
    const wsPath =
      platform === "ios"
        ? `${DEVICE_HUB_PREFIX}/vendor/serve-sim/helper/ws?${qs}`
        : `${DEVICE_HUB_PREFIX}/vendor/serve-emu/ws?${qs}`;

    let socket: T3SocketHandle;
    try {
      socket = await this.#transport.openWebSocket(wsPath, {});
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      if (/\b(401|403)\b/.test(message)) {
        throw new DeviceHubError(message, message.includes("403") ? 403 : 401);
      }
      throw new DeviceHubError(`Failed to connect device input (${message})`, 502);
    }

    const ready =
      platform === "ios"
        ? new Promise<void>((resolve) => {
            let settled = false;
            const done = () => {
              if (settled) return;
              settled = true;
              clearTimeout(admitTimer);
              resolve();
            };
            const admitTimer = setTimeout(done, 1200);
            socket.onMessage((raw) => {
              if (typeof raw !== "string" && raw.byteLength >= 1 && raw[0] === IOS_TAG_INPUT_ADMITTED) {
                done();
              }
            });
          })
        : Promise.resolve();

    const entry: PooledInputSocket = {
      socket,
      ready,
      closed: false,
      timer: setTimeout(() => this.#evictInputSocket(key), INPUT_POOL_IDLE_MS),
    };

    const markClosed = () => {
      entry.closed = true;
      clearTimeout(entry.timer);
      if (this.#inputSockets.get(key) === entry) {
        this.#inputSockets.delete(key);
      }
    };

    socket.onClose(markClosed);
    socket.onError(markClosed);
    this.#inputSockets.set(key, entry);
    await entry.ready;
    return socket;
  }

  #evictInputSocket(key: string): void {
    const entry = this.#inputSockets.get(key);
    if (!entry) return;
    entry.closed = true;
    clearTimeout(entry.timer);
    this.#inputSockets.delete(key);
    entry.socket.close(1000, "idle");
  }

  async #callDeviceRpc(tag: string, payload: Record<string, unknown>): Promise<void> {
    const ticket = await this.#mintTicket("rpc");
    const socket = await this.#transport.openWebSocket(
      `/ws?wsTicket=${encodeURIComponent(ticket)}&orchestrationProtocol=2`,
      {},
    );
    const requestId = `dev-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

    await new Promise<void>((resolve, reject) => {
      let settled = false;
      const fail = (err: Error) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        socket.close(1000, "error");
        reject(err);
      };
      const succeed = () => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        socket.close(1000, "done");
        resolve();
      };

      const timer = setTimeout(() => {
        fail(new DeviceHubError(`Timed out waiting for ${tag}`, 504));
      }, 15_000);

      socket.onMessage((raw) => {
        if (typeof raw !== "string") return;
        let parsed: unknown;
        try {
          parsed = JSON.parse(raw);
        } catch {
          return;
        }
        const frames = Array.isArray(parsed) ? parsed : [parsed];
        for (const frame of frames) {
          if (typeof frame !== "object" || frame === null) continue;
          const rec = frame as Record<string, unknown>;
          if (rec._tag !== "Exit" || String(rec.requestId) !== requestId) continue;
          const exit = rec.exit as Record<string, unknown> | undefined;
          if (exit?._tag === "Success") {
            succeed();
            return;
          }
          fail(new DeviceHubError(extractErrorMessageFromExit(exit), 502));
          return;
        }
      });

      socket.onError((err) => {
        fail(new DeviceHubError(err.message, 502));
      });

      socket.onClose((code, reason) => {
        if (!settled) {
          fail(
            new DeviceHubError(
              `T3 RPC socket closed (${code}${reason ? `: ${reason}` : ""})`,
              code === 4401 || code === 1008 ? 401 : 502,
            ),
          );
        }
      });

      socket.sendText(
        JSON.stringify({
          _tag: "Request",
          id: requestId,
          tag,
          payload,
          headers: [],
        }),
      );
    });
  }

  async sendDeviceAction(params: DeviceActionParams): Promise<DeviceActionResult> {
    const hostId = normalizeHostId(params.hostId);
    const { deviceId, platform, action } = params;

    if (action.type === "setAppearance") {
      await this.#callDeviceRpc("device.action", {
        ...(hostId ? { hostId } : {}),
        deviceId,
        type: "setAppearance",
        value: action.value,
      });
      return { ok: true };
    }

    if (action.type === "openUrl") {
      await this.#callDeviceRpc("device.action", {
        ...(hostId ? { hostId } : {}),
        deviceId,
        type: "openUrl",
        url: action.url,
      });
      return { ok: true };
    }

    if (action.type === "shutdown") {
      this.#evictInputSocket(`${hostId ?? "local"}:${platform}:${deviceId}`);
      await this.#callDeviceRpc("device.shutdown", {
        ...(hostId ? { hostId } : {}),
        deviceId,
        platform,
      });
      return { ok: true };
    }

    if (action.type === "rotate") {
      if (platform === "android") {
        await this.#callDeviceRpc("device.action", {
          ...(hostId ? { hostId } : {}),
          deviceId,
          type: "setOrientation",
          value: action.orientation ?? "landscape_left",
        });
        return { ok: true };
      }
      const socket = await this.#getInputSocket(platform, deviceId, hostId);
      socket.sendBinary(
        taggedJson(IOS_MSG_ORIENTATION, {
          orientation: action.orientation ?? "landscape_left",
        }),
      );
      return { ok: true };
    }

    const socket = await this.#getInputSocket(platform, deviceId, hostId);

    if (platform === "ios") {
      switch (action.type) {
        case "home":
          socket.sendBinary(taggedJson(IOS_MSG_BUTTON, { button: "home" }));
          return { ok: true };
        case "back":
          socket.sendBinary(taggedJson(IOS_MSG_TOUCH, { type: "begin", x: 0.02, y: 0.5 }));
          for (let step = 1; step <= 6; step += 1) {
            await sleep(22);
            socket.sendBinary(
              taggedJson(IOS_MSG_TOUCH, { type: "move", x: 0.02 + step * 0.12, y: 0.5 }),
            );
          }
          await sleep(18);
          socket.sendBinary(taggedJson(IOS_MSG_TOUCH, { type: "end", x: 0.78, y: 0.5 }));
          return { ok: true };
        case "recents":
          socket.sendBinary(taggedJson(IOS_MSG_BUTTON, { button: "app_switcher" }));
          return { ok: true };
        case "typeText": {
          for (const ch of action.text) {
            const key = hidForChar(ch);
            if (!key) continue;
            if (key.shift) {
              socket.sendBinary(taggedJson(IOS_MSG_KEY, { type: "down", usage: HID_SHIFT_LEFT }));
            }
            socket.sendBinary(taggedJson(IOS_MSG_KEY, { type: "down", usage: key.usage }));
            await sleep(14);
            socket.sendBinary(taggedJson(IOS_MSG_KEY, { type: "up", usage: key.usage }));
            if (key.shift) {
              socket.sendBinary(taggedJson(IOS_MSG_KEY, { type: "up", usage: HID_SHIFT_LEFT }));
            }
            await sleep(10);
          }
          return { ok: true };
        }
        case "tap": {
          const x = clampUnit(action.x);
          const y = clampUnit(action.y);
          socket.sendBinary(taggedJson(IOS_MSG_TOUCH, { type: "begin", x, y }));
          await sleep(35);
          socket.sendBinary(taggedJson(IOS_MSG_TOUCH, { type: "end", x, y }));
          return { ok: true };
        }
        case "swipe": {
          const x1 = clampUnit(action.x1);
          const y1 = clampUnit(action.y1);
          const x2 = clampUnit(action.x2);
          const y2 = clampUnit(action.y2);
          const steps = 8;
          const stepDelay = Math.max(12, Math.round((action.durationMs ?? 220) / steps));
          socket.sendBinary(taggedJson(IOS_MSG_TOUCH, { type: "begin", x: x1, y: y1 }));
          for (let i = 1; i <= steps; i += 1) {
            await sleep(stepDelay);
            const t = i / steps;
            socket.sendBinary(
              taggedJson(IOS_MSG_TOUCH, {
                type: "move",
                x: x1 + (x2 - x1) * t,
                y: y1 + (y2 - y1) * t,
              }),
            );
          }
          await sleep(16);
          socket.sendBinary(taggedJson(IOS_MSG_TOUCH, { type: "end", x: x2, y: y2 }));
          return { ok: true };
        }
      }
    }

    switch (action.type) {
      case "home":
        socket.sendText(JSON.stringify({ type: "home" }));
        return { ok: true };
      case "back":
        socket.sendText(JSON.stringify({ type: "back" }));
        return { ok: true };
      case "recents":
        socket.sendText(JSON.stringify({ type: "recents" }));
        return { ok: true };
      case "typeText": {
        for (const chunk of chunkUtf8Text(action.text)) {
          socket.sendText(JSON.stringify({ type: "text", text: chunk }));
        }
        return { ok: true };
      }
      case "tap": {
        const x = clampUnit(action.x);
        const y = clampUnit(action.y);
        socket.sendText(JSON.stringify({ type: "touch", action: "down", x, y }));
        await sleep(35);
        socket.sendText(JSON.stringify({ type: "touch", action: "up", x, y }));
        return { ok: true };
      }
      case "swipe": {
        const x1 = clampUnit(action.x1);
        const y1 = clampUnit(action.y1);
        const x2 = clampUnit(action.x2);
        const y2 = clampUnit(action.y2);
        const steps = 8;
        const stepDelay = Math.max(12, Math.round((action.durationMs ?? 220) / steps));
        socket.sendText(JSON.stringify({ type: "touch", action: "down", x: x1, y: y1 }));
        for (let i = 1; i <= steps; i += 1) {
          await sleep(stepDelay);
          const t = i / steps;
          socket.sendText(
            JSON.stringify({
              type: "touch",
              action: "move",
              x: x1 + (x2 - x1) * t,
              y: y1 + (y2 - y1) * t,
            }),
          );
        }
        await sleep(16);
        socket.sendText(JSON.stringify({ type: "touch", action: "up", x: x2, y: y2 }));
        return { ok: true };
      }
    }
  }
}
