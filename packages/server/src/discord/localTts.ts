import { spawn } from "node:child_process";

const MAX_LOCAL_TTS_BYTES = 8 * 1024 * 1024;
const LOCAL_TTS_TIMEOUT_MS = 15_000;
const MIN_WAV_BYTES = 45;

function pickEspeakVoice(text: string): string {
  return /[А-Яа-яЁё]/.test(text) ? "ru" : "en";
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
