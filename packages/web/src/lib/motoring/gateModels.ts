import { Carver } from "../world/carver.ts";
import type { Vec } from "../world/sculptor.ts";
import { CHROME, CREAM, DARK, lacquer } from "../world/vehicles/bodyPlan.ts";
import { SIDES } from "../world/vehicles/trim.ts";
import { GATE } from "./gate.ts";

const UP = Math.PI / 2;
const NAVY = lacquer(0x23365c);
const SIGNAL = lacquer(0xc3402f);
const POLISHED = { code: CHROME.code } as const;
const TO_THE_VIEWER: Vec = [UP, 0, 0];
const STRIPES = 7;

export function carvePost(): Carver {
  const a = new Carver(91, 0.3);
  const top = GATE.up + 0.14;
  a.box([0.42, 0.42, 0.05], [0, 0, 0.025], 0x8d929a, 0.014);
  for (const x of SIDES) for (const y of SIDES) {
    a.cylinder(0.019, 0.016, [x * 0.17, y * 0.17, 0.05], CHROME.color, 0.004, 6, POLISHED);
    a.cylinder(0.009, 0.026, [x * 0.17, y * 0.17, 0.05], CHROME.color, 0.002, 10, POLISHED);
  }
  a.box([0.28, 0.24, top - 0.05], [0, 0.03, 0.05 + (top - 0.05) / 2], NAVY.color, 0.035, { code: NAVY.code });
  a.box([0.31, 0.27, 0.05], [0, 0.03, top + 0.01], CREAM.color, 0.018, { code: CREAM.code });
  for (const face of SIDES) {
    const y = 0.03 + face * 0.121;
    a.box([0.2, 0.006, 0.42], [0, y, 0.4], 0x1c2a49, 0.0025);
    a.box([0.186, 0.008, 0.406], [0, y + face * 0.001, 0.4], NAVY.color, 0.003, { code: NAVY.code });
    for (const z of [0.24, 0.56]) a.box([0.014, 0.012, 0.046], [-0.1, y + face * 0.004, z], CHROME.color, 0.004, POLISHED);
    a.cylinder(0.013, 0.006, [0.07, y + face * 0.004 + 0.003, 0.4], CHROME.color, 0.001, 14, { ...POLISHED, turn: TO_THE_VIEWER });
    a.box([0.003, 0.0095, 0.013], [0.07, y + face * 0.005, 0.4], DARK.color);
    for (let i = 0; i < 4; i += 1) a.box([0.13, 0.009, 0.009], [0, y + face * 0.002, 0.71 + i * 0.024], DARK.color, 0.002);
  }
  a.cylinder(0.075, 0.07, [0, -0.05, GATE.up], CHROME.color, 0.01, 28, { ...POLISHED, turn: TO_THE_VIEWER });
  a.lathe([[0.058, 0], [0.062, 0.01], [0.05, 0.018], [0.044, 0.024]], [0, 0.03, top + 0.034], DARK.color, 24, { smooth: 50 });
  a.lathe([[0.043, 0.02], [0.046, 0.06], [0.036, 0.09], [0.018, 0.103], [0, 0.106]], [0, 0.03, top + 0.034], 0xf08a1c, 24, { smooth: 60, code: CREAM.code });
  a.at([0, 0.03, top + 0.034], [0, 0, 0], () => {
    for (let i = 0; i < 4; i += 1) a.tube(Array.from({ length: 6 }, (_, k): Vec => {
      const [turn, lean] = [(i / 4) * Math.PI * 2, (k / 5) * UP];
      return [Math.cos(turn) * Math.cos(lean) * 0.056, Math.sin(turn) * Math.cos(lean) * 0.056, 0.022 + Math.sin(lean) * 0.096];
    }), 0.003, CHROME.color, 6, POLISHED);
  });
  return a;
}

export function carveArm(): Carver {
  const a = new Carver(92, 0.1);
  const { long, thick } = GATE;
  const from = 0.16;
  const stripe = (long - from) / STRIPES;
  const y = -0.15;
  a.cylinder(0.052, 0.05, [0, y + 0.035, 0], DARK.color, 0.008, 24, { turn: TO_THE_VIEWER });
  a.cylinder(0.02, 0.014, [0, y - 0.015, 0], CHROME.color, 0.004, 6, { ...POLISHED, turn: TO_THE_VIEWER });
  a.box([0.3, 0.034, 0.1], [0.06, y, 0], CHROME.color, 0.01, POLISHED);
  a.box([0.17, 0.09, 0.15], [-0.17, y, 0], DARK.color, 0.022);
  for (const x of [0.12, 0.18]) for (const z of SIDES) a.cylinder(0.0075, 0.006, [x, y - 0.016, z * 0.034], DARK.color, 0.001, 6, { turn: TO_THE_VIEWER });
  for (let i = 0; i < STRIPES; i += 1) {
    const skin = i % 2 ? CREAM : SIGNAL;
    a.box([stripe + 0.0015, 0.038, thick * 1.7], [from + (i + 0.5) * stripe, y, 0], skin.color, i === STRIPES - 1 ? 0.012 : 0.006, { code: skin.code });
  }
  for (let i = 1; i < STRIPES; i += 2) for (const face of SIDES) a.cylinder(0.021, 0.004, [from + (i + 0.5) * stripe, y + face * 0.0195 + 0.002, 0], SIGNAL.color, 0.001, 18, { turn: TO_THE_VIEWER, code: CHROME.code });
  a.box([0.03, 0.05, thick * 2.2], [long, y, 0], DARK.color, 0.012);
  a.at([from + 1.5 * stripe, y - 0.022, -0.12], [0, 0, 0], () => {
    for (const side of SIDES) a.tube([[side * 0.13, 0, 0.085], [side * 0.13, 0, 0.055]], 0.004, CHROME.color, 6, POLISHED);
    a.box([0.36, 0.006, 0.12], [0, 0, 0], CREAM.color, 0.002, { code: CREAM.code });
    a.write("SLOW", 0.07, [0, -0.0045, 0], NAVY.color, [0, 0, 0], 0.0065);
    a.at([0, 0.0045, 0], [0, 0, Math.PI], () => a.write("SLOW", 0.07, [0, 0, 0], NAVY.color, [0, 0, 0], 0.0065));
  });
  return a;
}
