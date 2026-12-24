import { type Ring, ringOf, tone } from "../audio/rings.ts";

export type Tone = readonly [start: number, pitch: number, glideTo: number, level: number, ring: number];

export const sing = (tones: readonly Tone[], shape: OscillatorType = "sine"): Ring =>
  ringOf(tones.map(([after, pitch, to, level, lasts]) => tone(pitch, level, lasts, { after, to, shape })));
