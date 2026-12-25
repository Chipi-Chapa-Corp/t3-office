import { computePcm16Rms } from "./discord/audioPcm.js";
const TELL_EVERY_MS = 100;
const WHISPER_DB = -46;
const SHOUT_DB = -14;
export function loudnessOf(pcm16) {
    const decibels = 20 * Math.log10(computePcm16Rms(pcm16));
    const share = (decibels - WHISPER_DB) / (SHOUT_DB - WHISPER_DB);
    return Math.round(Math.min(1, Math.max(0, share)) * 100) / 100;
}
export class VoiceLevels {
    #tell;
    #loudest = new Map();
    #isTelling = false;
    constructor(tell) {
        this.#tell = tell;
    }
    hear(speakerId, pcm16) {
        const loudness = loudnessOf(pcm16);
        if (loudness === 0)
            return;
        this.#loudest.set(speakerId, Math.max(loudness, this.#loudest.get(speakerId) ?? 0));
        if (this.#isTelling)
            return;
        this.#isTelling = true;
        this.#tellSoon();
    }
    #tellSoon() {
        setTimeout(() => {
            this.#isTelling = this.#loudest.size > 0;
            this.#tell(Object.fromEntries(this.#loudest));
            this.#loudest.clear();
            if (this.#isTelling)
                this.#tellSoon();
        }, TELL_EVERY_MS);
    }
}
