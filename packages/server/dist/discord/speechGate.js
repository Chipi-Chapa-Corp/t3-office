const MIN_SPEECH_PEAK = 320;
const SPEECH_TO_UTTERANCE_RATIO = 0.06;
const SPEECH_TO_NOISE_RATIO = 2;
const NOISE_WINDOW_FRAMES = 75;
function peakPcm16(pcm) {
    const length = pcm.byteLength - (pcm.byteLength % 2);
    const view = new DataView(pcm.buffer, pcm.byteOffset, length);
    let peak = 0;
    for (let offset = 0; offset < length; offset += 16) {
        peak = Math.max(peak, Math.abs(view.getInt16(offset, true)));
    }
    return peak;
}
export class SpeechGate {
    #utterancePeak = 0;
    #recentPeaks = [];
    isSpeech(pcm) {
        const peak = peakPcm16(pcm);
        this.#utterancePeak = Math.max(this.#utterancePeak, peak);
        this.#recentPeaks.push(peak);
        if (this.#recentPeaks.length > NOISE_WINDOW_FRAMES)
            this.#recentPeaks.shift();
        const noisePeak = this.#recentPeaks.length === NOISE_WINDOW_FRAMES ? Math.min(...this.#recentPeaks) : 0;
        return (peak >=
            Math.max(MIN_SPEECH_PEAK, this.#utterancePeak * SPEECH_TO_UTTERANCE_RATIO, noisePeak * SPEECH_TO_NOISE_RATIO));
    }
    reset() {
        this.#utterancePeak = 0;
    }
}
