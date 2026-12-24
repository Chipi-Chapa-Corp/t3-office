import { type Signal, SAMPLE_RATE } from "../audio/dsp.ts";
import type { Score } from "../audio/score.ts";
import type { OfficeSoundEngine } from "../soundEngine.ts";
import voiceWorker from "./voice.worker.ts?worker&url";

const SWELL = 0.4;

interface Playing {
  readonly source: AudioBufferSourceNode;
  readonly gain: GainNode;
}

export class Voices {
  readonly #names: readonly string[];
  readonly #loudness = new Map<string, number>();
  readonly #worker: Worker;
  readonly #sung = new Map<string, AudioBuffer>();
  readonly #playing = new Map<string, Playing>();

  constructor(scores: Readonly<Record<string, Score>>) {
    this.#names = Object.keys(scores);
    this.#worker = new Worker(voiceWorker, { type: "module" });
    this.#worker.onmessage = ({ data: [name, left, right] }: MessageEvent<readonly [string, Signal, Signal]>) => {
      const buffer = new AudioBuffer({ length: left.length, numberOfChannels: 2, sampleRate: SAMPLE_RATE });
      buffer.copyToChannel(left, 0);
      buffer.copyToChannel(right, 1);
      this.#sung.set(name, buffer);
    };
    if (this.#names.length > 0) this.#worker.postMessage(scores);
  }

  sing(name: string, loudness: number): void {
    this.#loudness.set(name, loudness);
  }

  step(sounds: OfficeSoundEngine, clock: number): void {
    for (const [name, buffer] of this.#sung) {
      const playing = this.#playing.get(name) ?? this.#start(name, buffer, sounds, clock);
      playing?.gain.gain.setTargetAtTime(this.#loudness.get(name) ?? 0, playing.gain.context.currentTime, SWELL);
    }
  }

  dispose(): void {
    this.#worker.terminate();
    for (const { source, gain } of this.#playing.values()) {
      gain.gain.setTargetAtTime(0, gain.context.currentTime, SWELL);
      source.stop(gain.context.currentTime + SWELL * 6);
    }
    this.#playing.clear();
  }

  #start(name: string, buffer: AudioBuffer, sounds: OfficeSoundEngine, clock: number): Playing | null {
    let playing: Playing | null = null;
    sounds.play((ctx) => {
      const [source, gain] = [ctx.createBufferSource(), ctx.createGain()];
      [source.buffer, source.loop, gain.gain.value] = [buffer, true, 0];
      source.connect(gain);
      source.start(ctx.currentTime, clock % buffer.duration);
      playing = { source, gain };
      return gain;
    }, 1);
    if (playing) this.#playing.set(name, playing);
    return playing;
  }
}
