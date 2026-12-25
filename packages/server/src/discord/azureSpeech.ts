import { Readable, Transform, pipeline } from "node:stream";
import type { ReadableStream } from "node:stream/web";
import { started } from "./speechStream.ts";

export interface AzureSpeechConfig {
  readonly key: string;
  readonly region: string;
  readonly voice: string;
}

const AZURE_SPEECH_RATE = "+8%";

function escapeXml(raw: string): string {
  return raw
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

export function buildAzureSsml(text: string, voice: string): string {
  const safeText = escapeXml(text.trim());
  const safeVoice = escapeXml(voice);
  const langMatch = /^([a-z]{2}-[A-Z]{2})/.exec(safeVoice);
  const xmlLang = langMatch?.[1] ?? "ru-RU";
  return `<speak version='1.0' xml:lang='${xmlLang}'><voice name='${safeVoice}'><prosody rate='${AZURE_SPEECH_RATE}'>${safeText}</prosody></voice></speak>`;
}

export function monoPcm16ToStereoPcm16(mono: Uint8Array): Buffer {
  const sampleCount = Math.floor(mono.byteLength / 2);
  const out = Buffer.allocUnsafe(sampleCount * 4);
  for (let i = 0; i < sampleCount; i += 1) {
    const lo = mono[i * 2]!;
    const hi = mono[i * 2 + 1]!;
    const dst = i * 4;
    out[dst] = lo;
    out[dst + 1] = hi;
    out[dst + 2] = lo;
    out[dst + 3] = hi;
  }
  return out;
}

export function pcm16Doubler(headerBytes = 0): Transform {
  let received = Buffer.alloc(0);
  let isHeaderPassed = false;
  return new Transform({
    transform(chunk: Buffer, _encoding, done) {
      received = Buffer.concat([received, chunk]);
      if (!isHeaderPassed) {
        if (received.byteLength < headerBytes) return done();
        received = received.subarray(headerBytes);
        isHeaderPassed = true;
      }
      const doubled = monoPcm16ToStereoPcm16(received);
      received = received.subarray(doubled.byteLength / 2);
      done(null, doubled);
    },
  });
}

export function encodePcm16MonoToWav(pcm16: Uint8Array, sampleRate = 16_000): Buffer {
  const dataBytes = pcm16.byteLength - (pcm16.byteLength % 2);
  const header = Buffer.alloc(44);
  header.write("RIFF", 0, "ascii");
  header.writeUInt32LE(36 + dataBytes, 4);
  header.write("WAVE", 8, "ascii");
  header.write("fmt ", 12, "ascii");
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(1, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(sampleRate * 2, 28);
  header.writeUInt16LE(2, 32);
  header.writeUInt16LE(16, 34);
  header.write("data", 36, "ascii");
  header.writeUInt32LE(dataBytes, 40);
  return Buffer.concat([header, Buffer.from(pcm16.buffer, pcm16.byteOffset, dataBytes)]);
}

export async function openAzureNeuralTtsPcm48kStereoStream(
  text: string,
  config: AzureSpeechConfig,
  signal: AbortSignal,
): Promise<Readable> {
  const ssml = buildAzureSsml(text, config.voice);
  const url = `https://${config.region}.tts.speech.microsoft.com/cognitiveservices/v1`;
  const res = await fetch(url, {
    method: "POST",
    headers: {
      "Ocp-Apim-Subscription-Key": config.key,
      "Content-Type": "application/ssml+xml",
      "X-Microsoft-OutputFormat": "raw-48khz-16bit-mono-pcm",
      "User-Agent": "t3-office-vakhter",
    },
    body: ssml,
    signal: AbortSignal.any([signal, AbortSignal.timeout(15_000)]),
  });
  if (!res.ok || !res.body) {
    const detail = await res.text().catch(() => "");
    throw new Error(`Azure Neural TTS HTTP ${res.status}: ${detail.slice(0, 180)}`);
  }
  const mono = Readable.fromWeb(res.body as ReadableStream<Uint8Array>);
  return started(pipeline(mono, pcm16Doubler(), () => undefined), signal);
}
