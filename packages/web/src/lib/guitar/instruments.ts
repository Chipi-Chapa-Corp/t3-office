import { SAMPLE_RATE, type Signal } from "./phrase.ts";

const VOLUME = 0.42;
const CHOKE_SECONDS = 0.05;

interface Sounding {
  readonly gain: GainNode;
  readonly source: AudioBufferSourceNode;
}

export class Instruments {
  readonly #asked = new Map<string, Promise<Signal>>();
  readonly #sounding = new Map<string, Sounding>();

  async play(ctx: BaseAudioContext, id: string, phrase: Promise<Signal>, loudness: number, connect: (node: AudioNode) => void): Promise<void> {
    this.#asked.set(id, phrase);
    const signal = await phrase;
    if (this.#asked.get(id) !== phrase) return;
    this.#choke(id);
    const buffer = ctx.createBuffer(1, signal.length, SAMPLE_RATE);
    buffer.copyToChannel(signal, 0);
    const [source, gain] = [ctx.createBufferSource(), ctx.createGain()];
    source.buffer = buffer;
    gain.gain.value = loudness * VOLUME;
    connect(source.connect(gain));
    source.start();
    this.#sounding.set(id, { gain, source });
  }

  level(id: string, loudness: number): void {
    const sounding = this.#sounding.get(id);
    if (sounding) sounding.gain.gain.setTargetAtTime(loudness * VOLUME, sounding.gain.context.currentTime, CHOKE_SECONDS);
  }

  hush(id: string): void {
    this.#asked.delete(id);
    this.#choke(id);
  }

  #choke(id: string): void {
    const sounding = this.#sounding.get(id);
    if (!sounding) return;
    const { gain, source } = sounding;
    const now = gain.context.currentTime;
    gain.gain.setTargetAtTime(0, now, CHOKE_SECONDS / 3);
    source.stop(now + CHOKE_SECONDS * 2);
    this.#sounding.delete(id);
  }
}
