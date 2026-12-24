import type { Ring } from "./venue.ts";

export type Tone = readonly [start: number, pitch: number, glideTo: number, level: number, ring: number];

export function sing(tones: readonly Tone[], shape: OscillatorType = "sine"): Ring {
  return (ctx, volume) => {
    const out = ctx.createGain();
    out.gain.value = volume;
    for (const [start, pitch, glideTo, level, ring] of tones) {
      const from = ctx.currentTime + start;
      const [tone, envelope] = [ctx.createOscillator(), ctx.createGain()];
      tone.type = shape;
      tone.frequency.setValueAtTime(pitch, from);
      tone.frequency.exponentialRampToValueAtTime(glideTo, from + ring);
      envelope.gain.setValueAtTime(0, from);
      envelope.gain.linearRampToValueAtTime(level, from + 0.006);
      envelope.gain.exponentialRampToValueAtTime(0.0001, from + ring);
      tone.connect(envelope).connect(out);
      tone.start(from);
      tone.stop(from + ring);
    }
    return out;
  };
}
