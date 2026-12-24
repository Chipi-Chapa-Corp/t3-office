import type { AcousticPoint } from "../audio/acoustics.ts";
import { SAMPLE_RATE, type Signal } from "../guitar/phrase.ts";
import type { Channel, OfficeSoundEngine } from "../soundEngine.ts";
import type { TuneName } from "./tunes.ts";

const VOLUME = 0.28;
const EASES_IN = 0.06;
const LEAD = 0.04;

export interface Broadcast {
  readonly id: string;
  readonly tune: TuneName;
  readonly at: AcousticPoint;
  readonly reach: number;
  readonly gain: number;
}

interface Speaker {
  readonly tune: TuneName;
  readonly source: AudioBufferSourceNode;
  readonly gain: GainNode;
  readonly channel: Channel;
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

  play(sounds: Pick<OfficeSoundEngine, "isHeard" | "open">, broadcasts: readonly Broadcast[], clock: number): void {
    const audible = broadcasts.filter((broadcast) => broadcast.gain > 0 && sounds.isHeard(broadcast));
    for (const [id, { tune }] of this.#speakers) if (!audible.some((each) => each.id === id && each.tune === tune)) this.#stop(id);
    for (const broadcast of audible) (this.#speakers.get(broadcast.id) ?? this.#start(sounds, broadcast, clock))?.channel.place(broadcast);
  }

  #start(sounds: Pick<OfficeSoundEngine, "open">, broadcast: Broadcast, clock: number): Speaker | null {
    const { id, tune } = broadcast;
    const loop = this.#loops.get(tune);
    if (loop === undefined) {
      this.#loops.set(tune, null);
      void this.#record(tune).then((recorded) => this.#loops.set(tune, recorded));
    }
    const channel = loop && sounds.open(broadcast);
    if (!channel) return null;
    const { ctx, input } = channel;
    const buffer = ctx.createBuffer(1, loop.length, SAMPLE_RATE);
    buffer.copyToChannel(loop, 0);
    const [source, gain] = [ctx.createBufferSource(), ctx.createGain()];
    source.buffer = buffer;
    source.loop = true;
    source.onended = channel.close;
    gain.gain.value = 0;
    gain.gain.setTargetAtTime(VOLUME, ctx.currentTime, EASES_IN);
    source.connect(gain).connect(input);
    source.start(ctx.currentTime + LEAD, (clock + LEAD) % buffer.duration);
    const speaker = { tune, source, gain, channel };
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
