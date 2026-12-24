import os from "node:os";
import path from "node:path";
import { TranscribeModel } from "transcribe-cpp";
const DEFAULT_STT_MODELS_DIR = "/opt/stt";
const SPEECH_MODEL = "GigaAM-Dev-Q8_0.gguf";
const TERMS_MODEL = "parakeet-ultra-Q8_0.gguf";
const VOICE_ACTIVITY_MODEL = "silero-vad-v6.2-F32.gguf";
const MAX_THREADS = 4;
const WARM_UP_SAMPLES = 5 * 16_000;
const RECOGNITION = { language: "ru", timestamps: "none" };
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
let recognizer = null;
let termsRecognizer = null;
function loadModel(file) {
    const modelsDir = process.env.STT_MODELS_DIR || DEFAULT_STT_MODELS_DIR;
    return TranscribeModel.load(path.join(modelsDir, file), { backend: "cpu" });
}
function createSpeechSession(model) {
    return model.createSession({ nThreads: Math.min(MAX_THREADS, os.availableParallelism()) });
}
async function loadRecognizer() {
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
async function loadTermsRecognizer() {
    const session = createSpeechSession(await loadModel(TERMS_MODEL));
    await session.run(new Float32Array(WARM_UP_SAMPLES), RECOGNITION);
    return session;
}
function pcm16ToFloat32(pcm16) {
    const view = new DataView(pcm16.buffer, pcm16.byteOffset, pcm16.byteLength);
    return Float32Array.from({ length: Math.floor(pcm16.byteLength / 2) }, (_, index) => view.getInt16(index * 2, true) / 32_768);
}
export async function warmUpLocalRecognition() {
    recognizer ??= loadRecognizer();
    termsRecognizer ??= loadTermsRecognizer();
    try {
        await Promise.all([recognizer, termsRecognizer]);
    }
    catch (error) {
        process.stderr.write(`[t3-office:stt] speech recognition is unavailable: ${String(error)}\n`);
    }
}
export async function transcribeSpeechLocally(pcm16) {
    recognizer ??= loadRecognizer();
    const { speech, voiceActivity } = await recognizer;
    const samples = pcm16ToFloat32(pcm16);
    const { segments } = await voiceActivity.run(samples);
    if (segments.length === 0)
        return "";
    const { text } = await speech.run(samples, RECOGNITION);
    return text;
}
export async function transcribeTermsLocally(pcm16, signal) {
    termsRecognizer ??= loadTermsRecognizer();
    const session = await termsRecognizer;
    const { text } = await session.run(pcm16ToFloat32(pcm16), {
        ...RECOGNITION,
        vocabulary: TERMS,
        signal,
    });
    return text;
}
