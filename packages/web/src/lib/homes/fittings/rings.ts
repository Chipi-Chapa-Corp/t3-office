import { hiss, ringOf, tone } from "../../audio/rings.ts";

export const CLICK = ringOf([tone(1900, 0.05, 0.03, { shape: "square", to: 900 })]);
export const LATCH = ringOf([tone(260, 0.12, 0.07, { shape: "triangle", to: 140 })], [hiss(1400, 0.08, 0.04)]);
export const CREAK = ringOf([tone(210, 0.05, 0.4, { shape: "sawtooth", to: 320 }), tone(140, 0.1, 0.09, { after: 0.36 })]);
export const RUSTLE = ringOf([], [hiss(3200, 0.09, 0.35, { width: 0.6 })]);
export const RUNNING_WATER = ringOf([], [hiss(2100, 0.1, 1.1, { width: 0.4 }), hiss(700, 0.07, 1.1, { width: 0.8 })]);
export const FLUSH = ringOf([tone(120, 0.05, 1.9, { to: 60 })], [hiss(900, 0.2, 2.6, { width: 0.4 }), hiss(3400, 0.05, 3.8, { after: 1.2, width: 2 })]);
export const WHISTLE = ringOf([tone(1850, 0.05, 0.62, { to: 1980 }), tone(1866, 0.04, 0.62, { to: 1990 })], [hiss(4200, 0.03, 0.62)]);
export const GAS = ringOf([], [hiss(1200, 0.12, 0.3), hiss(300, 0.14, 0.12, { after: 0.12 })]);
export const CLANK = ringOf([tone(420, 0.09, 0.3), tone(1130, 0.05, 0.18), tone(395, 0.05, 0.25, { after: 0.22 })]);
export const DRAWER_SLIDES = ringOf([tone(170, 0.04, 0.3, { shape: "triangle", to: 210 }), tone(120, 0.1, 0.07, { after: 0.28 })], [hiss(900, 0.06, 0.3)]);
export const KNOCKING = ringOf([0, 0.2, 0.4].map((after) => tone(190, 0.2, 0.08, { shape: "triangle", to: 90, after })).concat(tone(260, 0.12, 0.07, { shape: "triangle", to: 140, after: 1 })), [0, 0.2, 0.4].map((after) => hiss(700, 0.1, 0.03, { after })));
