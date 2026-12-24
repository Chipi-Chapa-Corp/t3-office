import { SAMPLE_RATE, type Signal } from "../guitar/phrase.ts";
import type { TuneName } from "./tunes.ts";

const VOLUME = 0.28;
const EASES_IN = 0.06;
const LEAD = 0.04;

export const OPEN_AIR = 20_000;

export interface Broadcast {
  readonly id: string;
  readonly tune: TuneName;
  readonly loudness: number;
  readonly cutoff: number;
}

interface Speaker {
  readonly tune: TuneName;
  readonly source: AudioBufferSourceNode;
  readonly gain: GainNode;
  readonly wall: BiquadFilterNode;
}

function record(tune: TuneName): Promise<Signal> {
  return new Promise((resolve) => {
    const worker = new Worker(new URL("./boombox.worker.ts", import.meta.url), { type: "module" });
    worker.onmessage = ({ data }: MessageEvent<Signal>) => {
      worker.terminate();
      resolve(data);
    };
    worker.postMessage(tune);
  });
}

export class Loudspeakers {
  readonly #record: (tune: TuneName) => Promise<Signal>;
  readonly #loops = new Map<TuneName, Signal | null>();
  readonly #speakers = new Map<string, Speaker>();

  constructor(recorder = record) {
    this.#record = recorder;
  }

  play(ctx: BaseAudioContext, broadcasts: readonly Broadcast[], clock: number, connect: (node: AudioNode) => void): void {
    const audible = broadcasts.filter(({ loudness }) => loudness > 0);
    for (const [id, { tune }] of this.#speakers) if (!audible.some((each) => each.id === id && each.tune === tune)) this.#stop(id);
    for (const { id, tune, loudness, cutoff } of audible) {
      const speaker = this.#speakers.get(id) ?? this.#start(ctx, id, tune, clock, connect);
      speaker?.gain.gain.setTargetAtTime(loudness * VOLUME, ctx.currentTime, EASES_IN);
      speaker?.wall.frequency.setTargetAtTime(cutoff, ctx.currentTime, EASES_IN);
    }
  }

  hush(): void {
    for (const id of this.#speakers.keys()) this.#stop(id);
  }

  #start(ctx: BaseAudioContext, id: string, tune: TuneName, clock: number, connect: (node: AudioNode) => void): Speaker | null {
    const loop = this.#loops.get(tune);
    if (loop === undefined) {
      this.#loops.set(tune, null);
      void this.#record(tune).then((recorded) => this.#loops.set(tune, recorded));
    }
    if (!loop) return null;
    const buffer = ctx.createBuffer(1, loop.length, SAMPLE_RATE);
    buffer.copyToChannel(loop, 0);
    const [source, gain, wall] = [ctx.createBufferSource(), ctx.createGain(), ctx.createBiquadFilter()];
    source.buffer = buffer;
    source.loop = true;
    gain.gain.value = 0;
    connect(source.connect(wall).connect(gain));
    source.start(ctx.currentTime + LEAD, (clock + LEAD) % buffer.duration);
    const speaker = { tune, source, gain, wall };
    this.#speakers.set(id, speaker);
    return speaker;
  }

  #stop(id: string): void {
    const { source, gain } = this.#speakers.get(id)!;
    const now = gain.context.currentTime;
    gain.gain.setTargetAtTime(0, now, EASES_IN / 3);
    source.stop(now + EASES_IN * 2);
    this.#speakers.delete(id);
  }
}
