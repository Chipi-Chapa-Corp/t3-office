import { hiss, ringOf, tone } from "../audio/rings.ts";

const PARTIALS = [[1, 1], [2.02, 0.5], [3.97, 0.2]] as const;
const TICKS = [0, 1, 2, 3, 4, 5] as const;

const hum = (pitch: number, seconds: number) =>
  ringOf(PARTIALS.map(([partial, share]) => tone(pitch * partial, 0.022 * share, seconds, { bend: { to: pitch * partial * 1.06, after: seconds * 0.3 }, to: pitch * partial * 0.97, shape: "sawtooth", attack: 0.06 })));

export const BEES_HUM = hum(228, 2.4);
export const LAMP_HUMS = hum(100, 1);
export const CROSSING_TICKS = ringOf(TICKS.map((tick) => tone(940, 0.03, 0.04, { after: tick * 0.22, shape: "square", attack: 0.002 })));
export const DUCK_SQUEAKS = ringOf(
  [tone(720, 0.09, 0.16, { bend: { to: 1280, after: 0.05 }, to: 640, shape: "triangle", attack: 0.01 }), tone(980, 0.04, 0.2, { after: 0.3, to: 1420, shape: "triangle", attack: 0.05 })],
  [hiss(2600, 0.03, 0.24, { after: 0.24, to: 3400, width: 2, attack: 0.06 })],
);
