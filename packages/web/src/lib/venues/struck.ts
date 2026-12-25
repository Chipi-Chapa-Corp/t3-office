import type { Ring } from "./venue.ts";

export type Tone = readonly [pitch: number, loudness: number, ring: number];

const STRIKE = 0.004;
const BENDS_FROM = 1.3;

export function struck(tones: readonly Tone[]): Ring {
  return (ctx, volume) => {
    const out = ctx.createGain();
    out.gain.value = volume;
    for (const [pitch, loudness, ring] of tones) {
      const [tone, envelope] = [ctx.createOscillator(), ctx.createGain()];
      tone.frequency.setValueAtTime(pitch * BENDS_FROM, ctx.currentTime);
      tone.frequency.exponentialRampToValueAtTime(pitch, ctx.currentTime + 0.03);
      envelope.gain.setValueAtTime(0, ctx.currentTime);
      envelope.gain.linearRampToValueAtTime(loudness, ctx.currentTime + STRIKE);
      envelope.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + STRIKE + ring);
      tone.connect(envelope).connect(out);
      tone.start();
      tone.stop(ctx.currentTime + STRIKE + ring);
    }
    return out;
  };
}
