import crypto from "node:crypto";
import { Readable } from "node:stream";
import type { ReadableStream } from "node:stream/web";
import { started } from "./speechStream.ts";

export interface PollyTtsConfig {
  readonly accessKeyId: string;
  readonly secretAccessKey: string;
  readonly region: string;
  readonly voice: string;
  readonly engine: string;
}

const POLLY_INPUT_SAMPLE_RATE = 16_000;
const MAX_POLLY_CHARS = 2_900;
const WARM_IDLE_MS = 40_000;
const POLLY_REQUEST_TIMEOUT_MS = 15_000;

let lastPollyUsedAt = 0;

function hmacSha256(key: Buffer | string, message: string): Buffer {
  return crypto.createHmac("sha256", key).update(message, "utf8").digest();
}

function sha256Hex(data: Buffer | string): string {
  return crypto.createHash("sha256").update(data).digest("hex");
}

function formatAmzDate(date: Date): { readonly amzDate: string; readonly dateStamp: string } {
  const amzDate = date.toISOString().replace(/[-:]|\.\d{3}/g, "");
  return { amzDate, dateStamp: amzDate.slice(0, 8) };
}

export function signPollyHeaders(
  body: Buffer,
  options: {
    readonly host: string;
    readonly region: string;
    readonly accessKeyId: string;
    readonly secretAccessKey: string;
    readonly now?: Date;
  },
): Record<string, string> {
  const { amzDate, dateStamp } = formatAmzDate(options.now ?? new Date());
  const payloadHash = sha256Hex(body);
  const canonicalHeaders = `content-type:application/json\nhost:${options.host}\nx-amz-date:${amzDate}\n`;
  const signedHeaders = "content-type;host;x-amz-date";
  const canonicalRequest = `POST\n/v1/speech\n\n${canonicalHeaders}\n${signedHeaders}\n${payloadHash}`;
  const scope = `${dateStamp}/${options.region}/polly/aws4_request`;
  const stringToSign = `AWS4-HMAC-SHA256\n${amzDate}\n${scope}\n${sha256Hex(canonicalRequest)}`;

  const kDate = hmacSha256(`AWS4${options.secretAccessKey}`, dateStamp);
  const kRegion = hmacSha256(kDate, options.region);
  const kService = hmacSha256(kRegion, "polly");
  const kSigning = hmacSha256(kService, "aws4_request");
  const signature = crypto
    .createHmac("sha256", kSigning)
    .update(stringToSign, "utf8")
    .digest("hex");

  return {
    "Content-Type": "application/json",
    "X-Amz-Date": amzDate,
    Authorization: `AWS4-HMAC-SHA256 Credential=${options.accessKeyId}/${scope}, SignedHeaders=${signedHeaders}, Signature=${signature}`,
  };
}

export function splitPollyText(text: string, limit = MAX_POLLY_CHARS): string[] {
  let clean = text.trim();
  if (clean.length === 0) return [];
  if (clean.length <= limit) return [clean];
  const parts: string[] = [];
  while (clean.length > limit) {
    let cut = clean.lastIndexOf(" ", limit);
    if (cut <= 0) cut = limit;
    parts.push(clean.slice(0, cut).trim());
    clean = clean.slice(cut).trim();
  }
  if (clean.length > 0) {
    parts.push(clean);
  }
  return parts;
}

export class Upsampler16kMonoTo48kStereo {
  #carryByte: number | null = null;
  #hasPrev = false;
  #prev = 0;

  feed(chunk: Uint8Array): Buffer {
    if (chunk.byteLength === 0) return Buffer.alloc(0);
    let working = chunk;
    if (this.#carryByte !== null) {
      const merged = new Uint8Array(chunk.byteLength + 1);
      merged[0] = this.#carryByte;
      merged.set(chunk, 1);
      this.#carryByte = null;
      working = merged;
    }
    if (working.byteLength % 2 === 1) {
      this.#carryByte = working[working.byteLength - 1]!;
      working = working.subarray(0, working.byteLength - 1);
    }
    const sampleCount = working.byteLength / 2;
    if (sampleCount === 0) return Buffer.alloc(0);

    const view = new DataView(working.buffer, working.byteOffset, working.byteLength);
    const out = Buffer.allocUnsafe(sampleCount * 3 * 4);
    let dst = 0;

    for (let i = 0; i < sampleCount; i += 1) {
      const cur = view.getInt16(i * 2, true);
      let s0: number;
      let s1: number;
      if (!this.#hasPrev) {
        s0 = cur;
        s1 = cur;
        this.#hasPrev = true;
      } else {
        s0 = Math.round((2 * this.#prev + cur) / 3);
        s1 = Math.round((this.#prev + 2 * cur) / 3);
      }
      this.#prev = cur;

      out.writeInt16LE(s0, dst);
      out.writeInt16LE(s0, dst + 2);
      out.writeInt16LE(s1, dst + 4);
      out.writeInt16LE(s1, dst + 6);
      out.writeInt16LE(cur, dst + 8);
      out.writeInt16LE(cur, dst + 10);
      dst += 12;
    }

    return out;
  }
}

export function warmPollyConnection(config: PollyTtsConfig, force = false): void {
  const now = Date.now();
  if (!force && lastPollyUsedAt > 0 && now - lastPollyUsedAt < WARM_IDLE_MS) {
    return;
  }
  lastPollyUsedAt = now;
  const host = `polly.${config.region}.amazonaws.com`;
  void fetch(`https://${host}/`, {
    method: "HEAD",
    signal: AbortSignal.timeout(3_000),
  }).catch(() => undefined);
}

async function fetchPollyPiece(
  piece: string,
  config: PollyTtsConfig,
  signal: AbortSignal,
): Promise<Readable> {
  const host = `polly.${config.region}.amazonaws.com`;
  const url = `https://${host}/v1/speech`;
  const body = Buffer.from(
    JSON.stringify({
      Engine: config.engine,
      OutputFormat: "pcm",
      SampleRate: String(POLLY_INPUT_SAMPLE_RATE),
      Text: piece,
      VoiceId: config.voice,
    }),
    "utf8",
  );
  const headers = signPollyHeaders(body, {
    host,
    region: config.region,
    accessKeyId: config.accessKeyId,
    secretAccessKey: config.secretAccessKey,
  });
  const res = await fetch(url, {
    method: "POST",
    headers,
    body,
    signal: AbortSignal.any([signal, AbortSignal.timeout(POLLY_REQUEST_TIMEOUT_MS)]),
  });
  if (!res.ok || !res.body) {
    const detail = await res.text().catch(() => "");
    throw new Error(`Amazon Polly HTTP ${res.status}: ${detail.slice(0, 180)}`);
  }
  return Readable.fromWeb(res.body as ReadableStream<Uint8Array>, { signal });
}

async function* sayPieces(
  pieces: readonly string[],
  config: PollyTtsConfig,
  signal: AbortSignal,
): AsyncGenerator<Buffer> {
  const upsampler = new Upsampler16kMonoTo48kStereo();
  for (const piece of pieces) {
    for await (const chunk of await fetchPollyPiece(piece, config, signal)) yield upsampler.feed(chunk);
  }
  lastPollyUsedAt = Date.now();
}

export async function openPollyTtsPcm48kStereoStream(
  text: string,
  config: PollyTtsConfig,
  signal: AbortSignal,
): Promise<Readable> {
  const pieces = splitPollyText(text);
  if (pieces.length === 0) return Readable.from([]);
  const stream = await started(Readable.from(sayPieces(pieces, config, signal), { objectMode: false }), signal);
  lastPollyUsedAt = Date.now();
  return stream;
}
