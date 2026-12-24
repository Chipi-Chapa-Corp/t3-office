import os from "node:os";
import path from "node:path";
import { TranscribeModel, type Session, type VadSession } from "transcribe-cpp";

const DEFAULT_STT_MODELS_DIR = "/opt/stt";
const SPEECH_MODEL = "GigaAM-Dev-Q8_0.gguf";
const VOICE_ACTIVITY_MODEL = "silero-vad-v6.2-F32.gguf";
const MAX_THREADS = 4;
const WARM_UP_SAMPLES = 5 * 16_000;
const RECOGNITION = { language: "ru", timestamps: "none" } as const;

interface Recognizer {
  readonly speech: Session;
  readonly voiceActivity: VadSession;
}

let recognizer: Promise<Recognizer> | null = null;

async function loadRecognizer(): Promise<Recognizer> {
  const modelsDir = process.env.STT_MODELS_DIR || DEFAULT_STT_MODELS_DIR;
  const load = (file: string) =>
    TranscribeModel.load(path.join(modelsDir, file), { backend: "cpu" });
  const [speechModel, voiceActivityModel] = await Promise.all([
    load(SPEECH_MODEL),
    load(VOICE_ACTIVITY_MODEL),
  ]);
  const speech = speechModel.createSession({
    nThreads: Math.min(MAX_THREADS, os.availableParallelism()),
  });
  const voiceActivity = voiceActivityModel.createVadSession({ nThreads: 1 });
  const silence = new Float32Array(WARM_UP_SAMPLES);
  await Promise.all([speech.run(silence, RECOGNITION), voiceActivity.run(silence)]);
  return { speech, voiceActivity };
}

function pcm16ToFloat32(pcm16: Uint8Array): Float32Array {
  const view = new DataView(pcm16.buffer, pcm16.byteOffset, pcm16.byteLength);
  return Float32Array.from(
    { length: Math.floor(pcm16.byteLength / 2) },
    (_, index) => view.getInt16(index * 2, true) / 32_768,
  );
}

export async function warmUpLocalRecognition(): Promise<void> {
  recognizer ??= loadRecognizer();
  try {
    await recognizer;
  } catch (error) {
    process.stderr.write(`[t3-office:stt] speech recognition is unavailable: ${String(error)}\n`);
  }
}

export async function transcribeSpeechLocally(pcm16: Uint8Array): Promise<string> {
  recognizer ??= loadRecognizer();
  const { speech, voiceActivity } = await recognizer;
  const samples = pcm16ToFloat32(pcm16);
  const { segments } = await voiceActivity.run(samples);
  if (segments.length === 0) return "";
  const { text } = await speech.run(samples, RECOGNITION);
  return text;
}
