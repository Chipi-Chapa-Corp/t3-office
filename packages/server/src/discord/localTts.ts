import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const MAX_LOCAL_TTS_BYTES = 16 * 1024 * 1024;
const LOCAL_TTS_TIMEOUT_MS = 20_000;
const MIN_WAV_BYTES = 45;
const DEFAULT_PIPER_BIN = "/opt/piper/piper/piper";
const DEFAULT_PIPER_VOICES_DIR = "/opt/piper/voices";
const DEFAULT_PIPER_SAMPLE_RATE = 22_050;

function isRussianText(text: string): boolean {
  return /[А-Яа-яЁё]/.test(text);
}

function pickEspeakVoice(text: string): string {
  return isRussianText(text) ? "ru" : "en";
}

function pickPiperModelName(text: string): string {
  return isRussianText(text) ? "ru_RU-dmitri-medium.onnx" : "en_US-ryan-medium.onnx";
}

function readPiperSampleRate(modelPath: string): number {
  const configPath = `${modelPath}.json`;
  try {
    const parsed = JSON.parse(fs.readFileSync(configPath, "utf8")) as {
      audio?: { sample_rate?: unknown };
    };
    const rate = parsed.audio?.sample_rate;
    if (typeof rate === "number" && Number.isFinite(rate) && rate >= 8_000 && rate <= 96_000) {
      return Math.round(rate);
    }
  } catch {
    void 0;
  }
  return DEFAULT_PIPER_SAMPLE_RATE;
}

export function wrapPcm16MonoAsWav(pcm16: Uint8Array, sampleRate: number): Uint8Array {
  const dataBytes = pcm16.byteLength - (pcm16.byteLength % 2);
  const out = new Uint8Array(44 + dataBytes);
  const view = new DataView(out.buffer);
  out.set([0x52, 0x49, 0x46, 0x46], 0);
  view.setUint32(4, 36 + dataBytes, true);
  out.set([0x57, 0x41, 0x56, 0x45], 8);
  out.set([0x66, 0x6d, 0x74, 0x20], 12);
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  out.set([0x64, 0x61, 0x74, 0x61], 36);
  view.setUint32(40, dataBytes, true);
  out.set(pcm16.subarray(0, dataBytes), 44);
  return out;
}

export async function synthesizeSpeechWithPiper(
  text: string,
): Promise<{ mimeType: string; bytes: Uint8Array } | null> {
  const trimmed = text.trim();
  if (trimmed.length === 0) return null;

  const piperBin = process.env.PIPER_BIN || DEFAULT_PIPER_BIN;
  const voicesDir = process.env.PIPER_VOICES_DIR || DEFAULT_PIPER_VOICES_DIR;
  const modelPath = path.join(voicesDir, pickPiperModelName(trimmed));

  if (!fs.existsSync(piperBin) || !fs.existsSync(modelPath)) {
    return null;
  }

  const sampleRate = readPiperSampleRate(modelPath);
  const piperDir = path.dirname(piperBin);
  const prevLdPath = process.env.LD_LIBRARY_PATH ?? "";
  const ldLibraryPath = prevLdPath ? `${piperDir}:${prevLdPath}` : piperDir;

  return new Promise((resolve) => {
    let settled = false;
    const finish = (result: { mimeType: string; bytes: Uint8Array } | null) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(result);
    };

    const child = spawn(
      piperBin,
      ["--model", modelPath, "--length-scale", "0.94", "--output-raw"],
      {
        stdio: ["pipe", "pipe", "ignore"],
        env: { ...process.env, LD_LIBRARY_PATH: ldLibraryPath },
      },
    );

    const chunks: Buffer[] = [];
    let totalBytes = 0;

    const timer = setTimeout(() => {
      child.kill("SIGKILL");
      finish(null);
    }, LOCAL_TTS_TIMEOUT_MS);

    child.stdout.on("data", (chunk: Buffer) => {
      if (settled) return;
      totalBytes += chunk.byteLength;
      if (totalBytes > MAX_LOCAL_TTS_BYTES) {
        child.kill("SIGKILL");
        finish(null);
        return;
      }
      chunks.push(chunk);
    });

    child.on("error", () => finish(null));

    child.on("close", (code) => {
      if (code !== 0 || totalBytes < 64) {
        finish(null);
        return;
      }
      const joined = Buffer.concat(chunks, totalBytes);
      const pcm = new Uint8Array(joined.buffer, joined.byteOffset, joined.byteLength);
      finish({
        mimeType: "audio/wav",
        bytes: wrapPcm16MonoAsWav(pcm, sampleRate),
      });
    });

    child.stdin.on("error", () => undefined);
    child.stdin.end(`${trimmed}\n`);
  });
}

export async function synthesizeSpeechWithEspeak(
  text: string,
): Promise<{ mimeType: string; bytes: Uint8Array } | null> {
  const trimmed = text.trim();
  if (trimmed.length === 0) return null;

  return new Promise((resolve) => {
    let settled = false;
    const finish = (result: { mimeType: string; bytes: Uint8Array } | null) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(result);
    };

    const child = spawn(
      "espeak-ng",
      ["-v", pickEspeakVoice(trimmed), "-s", "155", "--stdout", trimmed],
      { stdio: ["ignore", "pipe", "ignore"] },
    );

    const chunks: Buffer[] = [];
    let totalBytes = 0;

    const timer = setTimeout(() => {
      child.kill("SIGKILL");
      finish(null);
    }, LOCAL_TTS_TIMEOUT_MS);

    child.stdout.on("data", (chunk: Buffer) => {
      if (settled) return;
      totalBytes += chunk.byteLength;
      if (totalBytes > MAX_LOCAL_TTS_BYTES) {
        child.kill("SIGKILL");
        finish(null);
        return;
      }
      chunks.push(chunk);
    });

    child.on("error", () => finish(null));

    child.on("close", (code) => {
      if (code !== 0 || totalBytes < MIN_WAV_BYTES) {
        finish(null);
        return;
      }
      const joined = Buffer.concat(chunks, totalBytes);
      finish({
        mimeType: "audio/wav",
        bytes: new Uint8Array(joined.buffer, joined.byteOffset, joined.byteLength),
      });
    });
  });
}

export async function synthesizeSpeechLocally(
  text: string,
): Promise<{ mimeType: string; bytes: Uint8Array } | null> {
  const neural = await synthesizeSpeechWithPiper(text);
  if (neural) return neural;
  return synthesizeSpeechWithEspeak(text);
}
