import { spawn, type ChildProcessByStdio } from "node:child_process";
import path from "node:path";
import type { Readable, Writable } from "node:stream";
import { setTimeout as delay } from "node:timers/promises";
import { READ_ALOUD_SAMPLE_RATE } from "@t3-office/protocol";

const BACKUP_VOICE_DELAY_MS = 2_500;
const SILENCE_TIMEOUT_MS = 10_000;
const WAV_HEADER_BYTES = 44;
const DEFAULT_PIPER_BIN = "/opt/piper/piper/piper";
const RUSSIAN_VOICE = "ru_RU-dmitri-medium.onnx";
const ENGLISH_VOICE = "en_US-ryan-medium.onnx";
const DEFAULT_PIPER_VOICES_DIR = "/opt/piper/voices";
const OVERLONG_PHRASE =
  /(?=[^.!?…\n]{241})(?:[^.!?…\n]{120,239}[,;:]|[^.!?…\n]{120,240})\s+/gu;

interface SpeechCommand {
  readonly bin: string;
  readonly args: readonly string[];
  readonly env: NodeJS.ProcessEnv;
  readonly headerBytes: number;
}

interface Synthesizer {
  readonly child: ChildProcessByStdio<Writable, Readable, null>;
  readonly exitCode: Promise<number | null>;
}

interface SpeechAttempt {
  readonly speech: Promise<AsyncIterable<Buffer>>;
  cancel(): void;
}

const warmSynthesizers = new Map<string, Synthesizer>();

function isRussianText(text: string): boolean {
  return /[А-Яа-яЁё]/.test(text);
}

function piperCommand(voice: string): SpeechCommand {
  const bin = process.env.PIPER_BIN || DEFAULT_PIPER_BIN;
  const voicesDir = process.env.PIPER_VOICES_DIR || DEFAULT_PIPER_VOICES_DIR;
  const libraryPath = [path.dirname(bin), process.env.LD_LIBRARY_PATH].filter(Boolean).join(":");
  return {
    bin,
    args: ["--model", path.join(voicesDir, voice), "--length-scale", "0.94", "--output-raw"],
    env: { ...process.env, LD_LIBRARY_PATH: libraryPath },
    headerBytes: 0,
  };
}

function espeakCommand(text: string): SpeechCommand {
  return {
    bin: "espeak-ng",
    args: ["-v", isRussianText(text) ? "ru" : "en", "-s", "155", "--stdin", "--stdout"],
    env: process.env,
    headerBytes: WAV_HEADER_BYTES,
  };
}

function launch({ bin, args, env }: SpeechCommand): Synthesizer {
  const child = spawn(bin, args, { stdio: ["pipe", "pipe", "ignore"], env });
  child.stdin.on("error", () => undefined);
  const exitCode = new Promise<number | null>((resolve) => {
    child.on("error", () => resolve(null));
    child.on("close", resolve);
  });
  return { child, exitCode };
}

function commandKey({ bin, args }: SpeechCommand): string {
  return [bin, ...args].join("\0");
}

function keepWarm(command: SpeechCommand): void {
  const key = commandKey(command);
  if (warmSynthesizers.has(key)) return;
  const synthesizer = launch(command);
  warmSynthesizers.set(key, synthesizer);
  void synthesizer.exitCode.then(() => {
    if (warmSynthesizers.get(key) === synthesizer) warmSynthesizers.delete(key);
  });
}

function takeSynthesizer(command: SpeechCommand): Synthesizer {
  const key = commandKey(command);
  const warm = warmSynthesizers.get(key);
  warmSynthesizers.delete(key);
  return warm ?? launch(command);
}

export function warmUpLocalSpeech(): void {
  for (const voice of [RUSSIAN_VOICE, ENGLISH_VOICE]) keepWarm(piperCommand(voice));
}

async function readSpeech(
  { child, exitCode }: Synthesizer,
  command: SpeechCommand,
  text: string,
): Promise<AsyncIterable<Buffer>> {
  const killOnSilence = () => setTimeout(() => child.kill("SIGKILL"), SILENCE_TIMEOUT_MS);

  child.stdin.end(`${text.replace(OVERLONG_PHRASE, "$&\n")}\n`);

  const output: AsyncIterableIterator<Buffer> = child.stdout.iterator();
  let head = Buffer.alloc(0);
  let silenceTimer = killOnSilence();
  while (head.byteLength <= command.headerBytes) {
    const next = await output.next();
    if (next.done) {
      clearTimeout(silenceTimer);
      throw new Error(`${path.basename(command.bin)} produced no audio`);
    }
    head = Buffer.concat([head, next.value]);
  }
  clearTimeout(silenceTimer);

  return (async function* () {
    try {
      yield head.subarray(command.headerBytes);
      silenceTimer = killOnSilence();
      for await (const chunk of output) {
        clearTimeout(silenceTimer);
        yield chunk;
        silenceTimer = killOnSilence();
      }
      if ((await exitCode) !== 0) {
        throw new Error(`${path.basename(command.bin)} stopped before the end of the text`);
      }
    } finally {
      clearTimeout(silenceTimer);
      child.kill("SIGKILL");
    }
  })();
}

function startSpeech(
  command: SpeechCommand,
  text: string,
  signal: AbortSignal | undefined,
): SpeechAttempt {
  const synthesizer = takeSynthesizer(command);
  const cancel = () => void synthesizer.child.kill("SIGKILL");
  signal?.addEventListener("abort", cancel);
  return { speech: readSpeech(synthesizer, command, text), cancel };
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

export async function streamSpeechLocally(
  text: string,
  signal?: AbortSignal,
): Promise<AsyncIterable<Buffer>> {
  const piper = piperCommand(isRussianText(text) ? RUSSIAN_VOICE : ENGLISH_VOICE);
  try {
    const main = startSpeech(piper, text, signal);
    const speaksInTime = await Promise.race([
      main.speech.then(() => true, () => false),
      delay(BACKUP_VOICE_DELAY_MS, false, { ref: false }),
    ]);
    if (speaksInTime) return await main.speech;

    signal?.throwIfAborted();
    process.stderr.write("[t3-office:tts] Piper is late or broken; starting espeak-ng as well\n");
    const backup = startSpeech(espeakCommand(text), text, signal);
    const [first, other] = await Promise.any([
      main.speech.then(() => [main, backup] as const),
      backup.speech.then(() => [backup, main] as const),
    ]);
    other.cancel();
    return await first.speech;
  } finally {
    keepWarm(piper);
  }
}

export async function synthesizeSpeechLocally(
  text: string,
): Promise<{ mimeType: string; bytes: Uint8Array } | null> {
  try {
    const chunks: Buffer[] = [];
    for await (const chunk of await streamSpeechLocally(text)) {
      chunks.push(chunk);
    }
    return {
      mimeType: "audio/wav",
      bytes: wrapPcm16MonoAsWav(Buffer.concat(chunks), READ_ALOUD_SAMPLE_RATE),
    };
  } catch {
    return null;
  }
}
