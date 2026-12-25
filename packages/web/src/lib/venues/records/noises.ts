import type { Ring } from "../venue.ts";
import { TEETH } from "./pins.ts";

const PLUCKED = [[1, 0.5, 0.9], [2.76, 0.17, 0.4], [5.4, 0.06, 0.17]] as const;
const STRIKE = 0.004;

function ringTone(ctx: BaseAudioContext, out: AudioNode, hz: number, loudness: number, seconds: number, slides = 1): void {
  const [tone, envelope, now] = [ctx.createOscillator(), ctx.createGain(), ctx.currentTime];
  tone.frequency.setValueAtTime(hz * slides, now);
  tone.frequency.exponentialRampToValueAtTime(hz, now + seconds / 2);
  envelope.gain.setValueAtTime(0, now);
  envelope.gain.linearRampToValueAtTime(loudness, now + STRIKE);
  envelope.gain.exponentialRampToValueAtTime(0.0001, now + STRIKE + seconds);
  tone.connect(envelope).connect(out);
  tone.start();
  tone.stop(now + STRIKE + seconds);
}

const sound = (tones: readonly (readonly [hz: number, loudness: number, seconds: number, slides?: number])[]): Ring => (ctx, volume) => {
  const out = ctx.createGain();
  out.gain.value = volume;
  for (const [hz, loudness, seconds, slides] of tones) ringTone(ctx, out, hz, loudness, seconds, slides);
  return out;
};

export const pluckTooth = (tooth: number): Ring => sound(PLUCKED.map(([times, loudness, seconds]) => [TEETH[tooth]! * times, loudness, seconds]));
export const flickSleeve: Ring = sound([[210, 0.32, 0.045, 2.6], [940, 0.1, 0.02, 1.8], [2900, 0.05, 0.012]]);
export const dropNeedle: Ring = sound([[92, 0.5, 0.09, 1.6], [1700, 0.07, 0.018], [3400, 0.05, 0.03, 0.7]]);
export const stampRecord: Ring = sound([[68, 0.8, 0.22, 2.2], [310, 0.25, 0.08, 1.5], [1240, 0.12, 0.05]]);
export const ringTill: Ring = sound([[150, 0.4, 0.05, 1.8], [2093, 0.3, 0.7], [3136, 0.16, 0.5], [4186, 0.06, 0.3]]);
export const setPin: Ring = sound([[1650, 0.2, 0.03, 1.3], [420, 0.18, 0.03]]);
