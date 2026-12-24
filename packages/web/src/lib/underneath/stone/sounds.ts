import type { Ring } from "../../venues/venue.ts";
import { THE_STONE } from "../motif.ts";

const HERTZ = 440 * 2 ** ((THE_STONE - 69) / 12);
const BODY = [[1, 0.9, 0.34], [2.76, 0.32, 0.12], [5.4, 0.16, 0.05]] as const;

export const knock = (pitch: number, loudness: number): Ring => (ctx, volume) => {
  const out = ctx.createGain();
  out.gain.value = volume * loudness;
  for (const [ratio, gain, ring] of BODY) {
    const [tone, envelope] = [ctx.createOscillator(), ctx.createGain()];
    tone.frequency.setValueAtTime(HERTZ * pitch * ratio * 1.6, ctx.currentTime);
    tone.frequency.exponentialRampToValueAtTime(HERTZ * pitch * ratio, ctx.currentTime + 0.04);
    envelope.gain.setValueAtTime(gain, ctx.currentTime);
    envelope.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + ring);
    tone.connect(envelope).connect(out);
    tone.start();
    tone.stop(ctx.currentTime + ring);
  }
  return out;
};

export const grind = (seconds: number): Ring => (ctx, volume) => {
  const [out, rumble, body] = [ctx.createGain(), ctx.createBufferSource(), ctx.createBiquadFilter()];
  const noise = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * seconds), ctx.sampleRate);
  const samples = noise.getChannelData(0);
  for (let i = 0, slow = 0; i < samples.length; i += 1) {
    slow = slow * 0.985 + (Math.random() - 0.5) * 0.3;
    samples[i] = slow * (0.6 + 0.4 * Math.sin(i / 900)) * Math.sin((Math.PI * i) / samples.length) ** 0.4;
  }
  [rumble.buffer, body.type, body.frequency.value, out.gain.value] = [noise, "lowpass", 420, volume * 2.4];
  rumble.connect(body).connect(out);
  rumble.start();
  return out;
};

export class Drone {
  readonly #tones: OscillatorNode[] = [];
  #out: GainNode | null = null;

  readonly ring: Ring = (ctx) => {
    const out = ctx.createGain();
    out.gain.value = 0;
    for (const [ratio, share] of [[1, 1], [2.003, 0.5], [3.01, 0.22]] as const) {
      const [tone, gain] = [ctx.createOscillator(), ctx.createGain()];
      [tone.frequency.value, gain.gain.value] = [HERTZ * ratio * 2, share];
      tone.connect(gain).connect(out);
      tone.start();
      this.#tones.push(tone);
    }
    this.#out = out;
    return out;
  };

  get isSounding(): boolean {
    return this.#out !== null;
  }

  sound(closeness: number): void {
    const now = this.#out!.context.currentTime;
    this.#out!.gain.setTargetAtTime(closeness ** 1.5 * 0.16, now, 0.25);
    for (const [i, tone] of this.#tones.entries()) tone.frequency.setTargetAtTime(HERTZ * (i + 1) * 2 ** (1 - closeness), now, 0.3);
  }

  hush(): void {
    for (const tone of this.#tones) tone.stop();
    this.#tones.length = 0;
    this.#out = null;
  }
}
