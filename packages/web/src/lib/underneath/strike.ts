import type { Ring } from "../venues/venue.ts";

type Tone = readonly [hz: number, loudness: number, seconds: number, to?: number];

const RISE = 0.003;

export const hertz = (midi: number): number => 440 * 2 ** ((midi - 69) / 12);

export const strike = (tones: readonly Tone[], type: OscillatorType = "sine"): Ring => (ctx, volume) => {
  const out = ctx.createGain();
  out.gain.value = volume;
  for (const [hz, loudness, seconds, to = hz] of tones) {
    const [tone, envelope] = [ctx.createOscillator(), ctx.createGain()];
    tone.type = type;
    tone.frequency.setValueAtTime(hz, ctx.currentTime);
    tone.frequency.exponentialRampToValueAtTime(to, ctx.currentTime + seconds);
    envelope.gain.setValueAtTime(0, ctx.currentTime);
    envelope.gain.linearRampToValueAtTime(loudness, ctx.currentTime + RISE);
    envelope.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + RISE + seconds);
    tone.connect(envelope).connect(out);
    tone.start();
    tone.stop(ctx.currentTime + seconds + 0.05);
  }
  return out;
};
