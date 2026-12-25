import os from "node:os";
import path from "node:path";
import { TranscribeModel, type Session, type VadSession } from "transcribe-cpp";

const DEFAULT_STT_MODELS_DIR = "/opt/stt";
const SPEECH_MODEL = "GigaAM-Dev-Q8_0.gguf";
const TERMS_MODEL = "parakeet-ultra-Q8_0.gguf";
const VOICE_ACTIVITY_MODEL = "silero-vad-v6.2-F32.gguf";
const MAX_THREADS = 4;
const WARM_UP_SAMPLES = 5 * 16_000;
const RECOGNITION = { language: "ru", timestamps: "none" } as const;
const TERMS = [
  "смержи",
  "задеплой на прод",
  "пулл реквест",
  "забенчмаркай",
  "логи",
  "CI",
  "ребейз на мейн",
  "запушь",
  "деплой",
  "тред",
  "коммит",
  "ветка",
  "стейджинг",
  "ревью",
  "бэкенд",
  "фронтенд",
  "докер",
  "контейнер",
  "агент",
  "Вахтёр",
  "Офис",
];

interface Recognizer {
  readonly speech: Session;
  readonly voiceActivity: VadSession;
}

let recognizer: Promise<Recognizer> | null = null;
let termsRecognizer: Promise<Session> | null = null;

function loadModel(file: string): Promise<TranscribeModel> {
  const modelsDir = process.env.STT_MODELS_DIR || DEFAULT_STT_MODELS_DIR;
  return TranscribeModel.load(path.join(modelsDir, file), { backend: "cpu" });
}

function createSpeechSession(model: TranscribeModel): Session {
  return model.createSession({ nThreads: Math.min(MAX_THREADS, os.availableParallelism()) });
}

async function loadRecognizer(): Promise<Recognizer> {
  const [speechModel, voiceActivityModel] = await Promise.all([
    loadModel(SPEECH_MODEL),
    loadModel(VOICE_ACTIVITY_MODEL),
  ]);
  const speech = createSpeechSession(speechModel);
  const voiceActivity = voiceActivityModel.createVadSession({ nThreads: 1 });
  const silence = new Float32Array(WARM_UP_SAMPLES);
  await Promise.all([speech.run(silence, RECOGNITION), voiceActivity.run(silence)]);
  return { speech, voiceActivity };
}

async function loadTermsRecognizer(): Promise<Session> {
  const session = createSpeechSession(await loadModel(TERMS_MODEL));
  await session.run(new Float32Array(WARM_UP_SAMPLES), RECOGNITION);
  return session;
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
  termsRecognizer ??= loadTermsRecognizer();
  try {
    await Promise.all([recognizer, termsRecognizer]);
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

export async function transcribeTermsLocally(
  pcm16: Uint8Array,
  signal: AbortSignal,
): Promise<string> {
  termsRecognizer ??= loadTermsRecognizer();
  const session = await termsRecognizer;
  const { text } = await session.run(pcm16ToFloat32(pcm16), {
    ...RECOGNITION,
    vocabulary: TERMS,
    signal,
  });
  return text;
}
