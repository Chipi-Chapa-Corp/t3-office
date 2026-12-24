import { hiss, ringOf, tone } from "../audio/rings.ts";

const SAGS = 0.988;
const VOICES = [
  [92, 0.9, 8, 0.012],
  [93.1, 0.5, 7.6, 0.02],
  [138.5, 0.62, 7, 0.02],
  [184.6, 0.5, 6.4, 0.05],
  [231, 0.55, 6, 0.09],
  [277.4, 0.4, 5.6, 0.14],
  [331, 0.36, 5.2, 0.2],
  [418, 0.3, 4.8, 0.28],
  [521, 0.24, 4.2, 0.36],
  [664, 0.17, 3.6, 0.44],
  [873, 0.12, 3, 0.5],
  [1190, 0.075, 2.5, 0.52],
  [1660, 0.045, 2, 0.5],
] as const;
const LOUDEST = 0.075;

export const GONG_SOUND = ringOf(
  [...VOICES.map(([pitch, share, lasts, attack]) => tone(pitch, LOUDEST * share, lasts, { to: pitch * SAGS, attack })), tone(118, LOUDEST * 2.2, 0.22, { to: 54, attack: 0.002 })],
  [hiss(2100, LOUDEST * 0.22, 3, { to: 900, width: 0.5, attack: 0.4 }), hiss(320, LOUDEST * 0.9, 0.07, { band: "lowpass", attack: 0.002 })],
);
export const STRIKE_REACH = 45;
export const RELEASE_GAIN = 0.8;
