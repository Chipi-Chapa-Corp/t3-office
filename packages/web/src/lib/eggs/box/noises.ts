import { hiss, ringOf, tone } from "../../audio/rings.ts";
import { every, score } from "../../underneath/instruments.ts";
import type { Score } from "../../audio/score.ts";

export const CLOISTER = ringOf([tone(98, 0.2, 2.6, { attack: 0.004 }), tone(146.5, 0.1, 2.1), tone(233, 0.07, 1.4), tone(392.4, 0.04, 0.8)], [hiss(500, 0.08, 0.06)]);
export const BOOM = ringOf([tone(92, 0.32, 0.9, { to: 30, shape: "triangle" })], [hiss(700, 0.32, 0.5, { band: "lowpass", grain: "brown" }), hiss(2600, 0.1, 0.35, { after: 0.05 })]);
export const THROTTLE = ringOf([tone(140, 0.16, 0.2, { to: 70, shape: "triangle" }), tone(620, 0.06, 0.09, { after: 0.12, shape: "square", to: 480 })], [hiss(1500, 0.16, 0.08), hiss(900, 0.12, 0.12, { after: 0.12 })]);
export const THUD = ringOf([tone(74, 0.34, 0.6, { to: 38 }), tone(311, 0.05, 0.9, { after: 0.04 })], [hiss(380, 0.22, 0.3, { band: "lowpass", grain: "brown" })]);
export const SQUEAK = ringOf([tone(880, 0.045, 0.16, { to: 1240, shape: "triangle" })], [hiss(2400, 0.05, 0.14)]);
export const SMACK = ringOf([tone(190, 0.22, 0.16, { to: 80, shape: "triangle" }), tone(1250, 0.05, 0.3)], [hiss(1900, 0.24, 0.05)]);
export const BUZZ = ringOf([tone(2350, 0.05, 0.7, { shape: "sawtooth", to: 2900, attack: 0.04 }), tone(2372, 0.05, 0.7, { shape: "sawtooth", to: 2920, attack: 0.04 })]);
export const CLUNK = ringOf([tone(220, 0.14, 0.14, { to: 130, shape: "triangle" })], [hiss(1100, 0.12, 0.06)]);

const BEATS = 16;
const ROOTS = [38, 41, 36, 43] as const;
const held = (midi: number, beat: number, beats: number, gain: number) => ({ midi, beat, beats, gain });

export const VOICES: Readonly<Record<"hum" | "flight" | "danger", Score>> = {
  hum: score({ bars: 4, gain: 0.9, notes: { pad: [held(38, 0, BEATS, 0.7), held(45, 0, BEATS, 0.45), held(52, 8, 8, 0.22)] } }),
  flight: score({
    bars: 4,
    notes: {
      bass: ROOTS.flatMap((root, bar) => Array.from({ length: 16 }, (_, i) => held(root - (i % 4 === 3 ? 0 : 12) + (i % 8 === 6 ? 12 : 0), bar * 4 + i * 0.25, 0.2, i % 4 === 0 ? 1 : 0.55))),
      pluck: ROOTS.flatMap((root, bar) => [0, 7, 10, 14, 12, 7].map((up, i) => held(root + 24 + up, bar * 4 + i * 0.66, 0.5, 0.7 - i * 0.06))),
      strings: ROOTS.map((root, bar) => held(root + 24, bar * 4, 3.9, 0.6)),
    },
    hits: { joint: every(1, BEATS, (i) => (i % 2 ? 0.45 : 0.9)), key: every(0.5, BEATS, (i) => (i % 2 ? 0.5 : 0.2)) },
  }),
  danger: score({
    bars: 4,
    notes: { reed: Array.from({ length: 8 }, (_, i) => held(i % 2 ? 62 : 63, i * 2, 1.7, 0.8)), lowStrings: Array.from({ length: 32 }, (_, i) => held(i % 8 === 7 ? 51 : 50, i * 0.5, 0.3, i % 2 ? 0.5 : 0.9)) },
    hits: { heart: every(1, BEATS, () => 0.9) },
  }),
};
