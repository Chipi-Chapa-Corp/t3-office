import { ringOf, tone } from "../../../../audio/rings.ts";
import { TEMPO } from "../../../../underneath/motif.ts";

const BEAT = 60 / TEMPO;
const BARS = 5;
const [F, E] = [349.2, 329.6];
const swell = (bar: number): number => Math.sin(((bar + 0.5) / BARS) * Math.PI);

export const TRAIN_FAR_BELOW = ringOf([
  ...Array.from({ length: BARS * 2 }, (_, half) =>
    [0, 0.17].map((late, i) => tone(i ? 62 : 84, 0.2 * swell(half / 2), 0.32, { shape: "triangle", to: i ? 48 : 60, after: half * 2 * BEAT + late })),
  ).flat(),
  tone(F, 0.03, 2.6, { to: E, after: 3 * 4 * BEAT }),
  tone(F * 1.5, 0.014, 2.6, { to: E * 1.5, after: 3 * 4 * BEAT }),
]);
