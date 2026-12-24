import { hiss, ringOf, tone } from "../audio/rings.ts";

const MAINS = [[100, 0.022], [202, 0.011], [397, 0.0044]] as const;
const TICKS = [0, 1, 2, 3, 4, 5] as const;

export const LAMP_HUMS = ringOf(MAINS.map(([pitch, loudness]) => tone(pitch, loudness, 1, { bend: { to: pitch * 1.06, after: 0.3 }, to: pitch * 0.97, shape: "sawtooth", attack: 0.06 })));
export const CROSSING_TICKS = ringOf(TICKS.map((tick) => tone(940, 0.03, 0.04, { after: tick * 0.22, shape: "square", attack: 0.002 })));
export const DUCK_SQUEAKS = ringOf(
  [tone(720, 0.09, 0.16, { bend: { to: 1280, after: 0.05 }, to: 640, shape: "triangle", attack: 0.01 }), tone(980, 0.04, 0.2, { after: 0.3, to: 1420, shape: "triangle", attack: 0.05 })],
  [hiss(2600, 0.03, 0.24, { after: 0.24, to: 3400, width: 2, attack: 0.06 })],
);
