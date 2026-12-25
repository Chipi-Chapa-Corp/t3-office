import { spawn, type ChildProcessByStdio } from "node:child_process";
import path from "node:path";
import { PassThrough, Readable, pipeline, type Writable } from "node:stream";
import { buffer } from "node:stream/consumers";
import { setTimeout as delay } from "node:timers/promises";
import { READ_ALOUD_SAMPLE_RATE } from "@t3-office/protocol";
import { encodePcm16MonoToWav, pcm16Doubler } from "./azureSpeech.ts";
import { spawnPcm48kStereoDecoder } from "./pcmDecoder.ts";
import { splitSentences } from "./sentences.ts";
import { started } from "./speechStream.ts";

const BACKUP_VOICE_DELAY_MS = 2_500;
const SILENCE_TIMEOUT_MS = 10_000;
const WAV_HEADER_BYTES = 44;
const FRAME_HEADER_BYTES = 8;
const SMALLEST_PROBE_BYTES = "32";
const DEFAULT_OFFICE_SPEECH_BIN = "/opt/office-speech/office-speech";
const VOICE = "ru_m5";

class OfficeVoice {
  readonly #child: ChildProcessByStdio<Writable, Readable, null>;
  readonly #speeches = new Map<number, PassThrough>();
  #lastId = 0;
  #received = Buffer.alloc(0);
  #silenceTimer: NodeJS.Timeout | undefined;

  constructor(onExit: () => void) {
    const bin = process.env.OFFICE_SPEECH_BIN || DEFAULT_OFFICE_SPEECH_BIN;
    const directory = path.dirname(bin);
    this.#child = spawn(bin, [path.join(directory, "model/text/ru"), path.join(directory, "voice"), VOICE], {
      stdio: ["pipe", "pipe", "ignore"],
    });
    this.#child.stdin.on("error", () => undefined);
    this.#child.stdout.on("data", (chunk: Buffer) => this.#receive(chunk));
    const fail = () => {
      onExit();
      clearTimeout(this.#silenceTimer);
      for (const speech of this.#speeches.values()) speech.destroy(new Error("The office voice stopped"));
      this.#speeches.clear();
    };
    this.#child.on("error", fail);
    this.#child.on("close", fail);
  }

  say(text: string): Readable {
    const id = ++this.#lastId;
    const speech = new PassThrough();
    this.#speeches.set(id, speech);
    speech.on("close", () => {
      if (this.#speeches.delete(id)) this.#child.stdin.write(`${id}\n`);
      this.#watchSilence();
    });
    this.#child.stdin.write(`${id}\t${text.replace(/\s+/g, " ")}\n`);
    this.#watchSilence();
    return speech;
  }

  stop(): void {
    this.#child.kill("SIGKILL");
  }

  #watchSilence(): void {
    clearTimeout(this.#silenceTimer);
    if (this.#speeches.size > 0) this.#silenceTimer = setTimeout(() => this.stop(), SILENCE_TIMEOUT_MS);
  }

  #receive(chunk: Buffer): void {
    this.#received = Buffer.concat([this.#received, chunk]);
    while (this.#received.byteLength >= FRAME_HEADER_BYTES) {
      const id = this.#received.readUInt32LE(0);
      const end = FRAME_HEADER_BYTES + this.#received.readUInt32LE(4);
      if (this.#received.byteLength < end) break;
      const speech = this.#speeches.get(id);
      if (end > FRAME_HEADER_BYTES) {
        speech?.write(this.#received.subarray(FRAME_HEADER_BYTES, end));
      } else {
        this.#speeches.delete(id);
        speech?.end();
      }
      this.#received = this.#received.subarray(end);
    }
    this.#watchSilence();
  }
}

let officeVoice: OfficeVoice | null = null;

export function warmUpLocalSpeech(): OfficeVoice {
  if (officeVoice) return officeVoice;
  const voice = new OfficeVoice(() => {
    if (officeVoice === voice) officeVoice = null;
  });
  officeVoice = voice;
  return voice;
}

export function stopLocalSpeech(): void {
  officeVoice?.stop();
  officeVoice = null;
}

async function* saySentences(text: string): AsyncGenerator<Buffer> {
  const sentences = splitSentences(text);
  const say = (index: number) => {
    const sentence = sentences[index];
    if (sentence === undefined) return null;
    const speech = warmUpLocalSpeech().say(sentence);
    speech.on("error", () => undefined);
    return speech;
  };
  let current = say(0);
  let next: Readable | null = null;
  try {
    for (let index = 1; current; index += 1) {
      next = say(index);
      yield* current;
      current = next;
    }
  } finally {
    current?.destroy();
    next?.destroy();
  }
}

async function audible(speech: Readable, signal: AbortSignal): Promise<Readable> {
  await started(speech, signal);
  if (speech.readableLength === 0) throw new Error("The voice produced no audio");
  return speech;
}

function openOfficeVoice(text: string, signal: AbortSignal): Promise<Readable> {
  return audible(Readable.from(saySentences(text), { objectMode: false }), signal);
}

function openEspeak(text: string, signal: AbortSignal): Promise<Readable> {
  const language = /[А-Яа-яЁё]/.test(text) ? "ru" : "en";
  const child = spawn("espeak-ng", ["-v", language, "-s", "155", "--stdin", "--stdout"], {
    stdio: ["pipe", "pipe", "ignore"],
  });
  child.on("error", (err) => child.stdout.destroy(err));
  child.stdin.on("error", () => undefined);
  child.stdin.end(text);
  const speech = pipeline(child.stdout, pcm16Doubler(WAV_HEADER_BYTES), () => undefined);
  return audible(speech, signal);
}

type OpenVoice<Sound> = (signal: AbortSignal) => Promise<Sound>;

export async function openFirstVoice<Sound>(
  openMain: OpenVoice<Sound>,
  openBackup: OpenVoice<Sound>,
  signal: AbortSignal,
  turnToSpeak: Promise<void> = Promise.resolve(),
): Promise<Sound> {
  const mainLost = new AbortController();
  const backupLost = new AbortController();
  const main = openMain(AbortSignal.any([signal, mainLost.signal]));
  const speaksInTime = await Promise.race([
    main.then(() => true, () => false),
    turnToSpeak.then(() => delay(BACKUP_VOICE_DELAY_MS, false, { ref: false })),
  ]);
  if (speaksInTime) return main;

  signal.throwIfAborted();
  process.stderr.write("[t3-office:tts] The office voice is late or broken; starting the backup voice as well\n");
  const backup = openBackup(AbortSignal.any([signal, backupLost.signal]));
  const [sound, loser] = await Promise.any([
    main.then((opened) => [opened, backupLost] as const),
    backup.then((opened) => [opened, mainLost] as const),
  ]);
  loser.abort();
  return sound;
}

export function streamSpeechLocally(text: string, signal: AbortSignal): Promise<Readable> {
  return openFirstVoice(
    (mainSignal) => openOfficeVoice(text, mainSignal),
    (backupSignal) => openEspeak(text, backupSignal),
    signal,
  );
}

export async function openOfficeVoicePcm48kStereoStream(text: string, signal: AbortSignal): Promise<Readable> {
  const speech = await openOfficeVoice(text, signal);
  const decoder = spawnPcm48kStereoDecoder([
    ...["-f", "s16le", "-ar", String(READ_ALOUD_SAMPLE_RATE), "-ac", "1"],
    ...["-probesize", SMALLEST_PROBE_BYTES],
  ]);
  decoder.stdout.on("error", () => undefined);
  decoder.on("error", (err) => decoder.stdout.destroy(err));
  pipeline(speech, decoder.stdin, (err) => {
    if (err) decoder.stdout.destroy(err);
  });
  return decoder.stdout;
}

export async function synthesizeBackupSpeech(text: string): Promise<{ mimeType: string; bytes: Uint8Array }> {
  const pcm16 = await buffer(await openEspeak(text, new AbortController().signal));
  return { mimeType: "audio/wav", bytes: encodePcm16MonoToWav(pcm16, READ_ALOUD_SAMPLE_RATE) };
}
