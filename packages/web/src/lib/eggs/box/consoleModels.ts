import type { Carver } from "../../world/carver.ts";
import { blend, LAMP_CODES, type Vec } from "../../world/sculptor.ts";
import { any, BRASS, CREAM, disc, IRON, LIT, SIDES, STEEL, TAU, turned, UP, WHITE } from "../../world/shopJoinery.ts";
import { GLOSSY, POLISHED, screw } from "../../world/pieces/fittings.ts";
import type { Kind } from "./flight.ts";
import { limb } from "./hall.ts";
import { CONSOLE, DAIS, ROTOR, SELECTORS_ASIDE, SLOPE } from "./sizes.ts";

const [CORAL, CORAL_DEEP, PATINA, PATINA_DEEP, COPPER, RED, AMBER, GLOW, GLOW_HOT, BAKELITE] = [0xa87b52, 0x6b4329, 0x2f625c, 0x1f4440, 0xa55f34, 0xc23a2a, 0xf0a030, 0x3cb8a8, 0x8ff0dc, 0x211d1c] as const;
const BUTTONS = [0xd05a3c, 0xe0b040, 0x5aa0a8, 0xe8dcc4, 0x6a9a58] as const;
const LAMP = { code: LAMP_CODES.brake } as const;
const FACE = Math.PI / 6;

const onSlope = (a: Carver, face: number, draw: () => void): void => {
  const middle = (CONSOLE.rim + CONSOLE.neck) / 2;
  a.at([0, 0, 0], [0, 0, (face / 6) * TAU], () => a.at([0, -middle, DAIS.height + (CONSOLE.edge + CONSOLE.crown) / 2], [SLOPE, 0, 0], draw));
};

function gauge(a: Carver, x: number, y: number, radius: number, needle: number): void {
  a.at([x, y, 0.012], [0, 0, 0], () => {
    disc(a, radius, 0.028, [0, 0, 0], BRASS, 22, 0.006, POLISHED);
    disc(a, radius * 0.84, 0.002, [0, 0, 0.028], CREAM, 20);
    for (let i = 0; i < 9; i += 1) {
      const turn = -2.2 + (i / 8) * 4.4;
      a.box([0.004, radius * 0.17, 0.002], [Math.sin(turn) * radius * 0.68, Math.cos(turn) * radius * 0.68, 0.031], i > 6 ? RED : BAKELITE, 0, { turn: [0, 0, -turn] });
    }
    a.box([0.005, radius * 0.7, 0.002], [Math.sin(needle) * radius * 0.26, Math.cos(needle) * radius * 0.26, 0.033], RED, 0, { turn: [0, 0, -needle] });
    a.ball(radius * 0.09, [0, 0, 0.034], BRASS, 1);
  });
}

function buttons(a: Carver, [x, y]: readonly [number, number], columns: number, rows: number, apart: number): void {
  for (let i = 0; i < columns * rows; i += 1) {
    const at: Vec = [x + ((i % columns) - (columns - 1) / 2) * apart, y + (Math.floor(i / columns) - (rows - 1) / 2) * apart, 0.012];
    a.cylinder(apart * 0.36, 0.016, at, any(a, BUTTONS), 0.005, 12, a.random() < 0.4 ? LIT : GLOSSY);
  }
}

function toggles(a: Carver, x: number, y: number, count: number): void {
  a.box([count * 0.045 + 0.02, 0.05, 0.01], [x, y, 0.017], STEEL, 0.003, POLISHED);
  for (let i = 0; i < count; i += 1) a.at([x + (i - (count - 1) / 2) * 0.045, y, 0.02], [a.random() < 0.5 ? 0.5 : -0.5, 0, 0], () => a.cylinder(0.006, 0.04, [0, 0, 0], STEEL, 0.004, 8, POLISHED));
}

export const HARDWARE: Readonly<Record<Kind, (a: Carver) => void>> = {
  turn: (a) => {
    disc(a, 0.2, 0.02, [0, 0, 0.01], COPPER, 26, 0.006, POLISHED);
    a.cylinder(0.05, 0.06, [0, 0, 0.02], BRASS, 0.01, 14, POLISHED);
    for (const side of SIDES) a.tube([[side * 0.13, 0.12, 0.02], [side * 0.2, 0.17, 0.06], [side * 0.24, 0.19, 0]], 0.022, COPPER, 9, POLISHED);
    a.box([0.36, 0.05, 0.016], [0, -0.235, 0.014], BAKELITE, 0.005);
  },
  hit: (a) => {
    a.box([0.3, 0.26, 0.03], [0, 0, 0.02], STEEL, 0.008, POLISHED);
    for (const x of SIDES) for (const y of SIDES) screw(a, [x * 0.125, y * 0.105, 0.035], [0, 0, 0]);
    disc(a, 0.085, 0.035, [0, 0, 0.034], BAKELITE, 20, 0.008);
    a.ball(0.068, [0, 0, 0.066], RED, 3, { ...GLOSSY, stretch: [1, 1, 0.6] });
    for (const side of SIDES) for (let i = 0; i < 5; i += 1) a.ring(0.02, 0.006, [side * 0.112, -0.06 + i * 0.03, 0.045], COPPER, 10, 5, [UP, 0, 0]);
  },
  pair: (a) => {
    a.box([0.17, 0.32, 0.03], [0, 0, 0.02], BRASS, 0.008, POLISHED);
    a.box([0.03, 0.27, 0.006], [0, 0, 0.036], BAKELITE);
    for (const y of SIDES) a.quad(0.06, 0.028, [0.055, y * 0.12, 0.037], y < 0 ? AMBER : CREAM, { turn: [-UP, 0, 0] });
  },
  hold: () => undefined,
};

export function consoleBody(a: Carver): void {
  const base = DAIS.height;
  const { rim, edge, neck, crown } = CONSOLE;
  a.lathe([[0.62, base], [0.5, base + 0.12], [0.4, base + 0.4], [0.5, base + 0.68], [0.94, base + edge - 0.06]], [0, 0, 0], CORAL_DEEP, 24, { isOpen: true, smooth: 60 });
  for (let face = 0; face < 6; face += 1) a.at([0, 0, 0], [0, 0, ((face + 0.5) / 6) * TAU], () => {
    limb(a, [[0, -0.98, base - 0.02], [0, -0.74, base + 0.16], [0, -0.52, base + 0.44], [0, -0.7, base + 0.72], [0, -1.12, base + edge]], [0.1, 0.075, 0.07, 0.075, 0.07], CORAL, CORAL_DEEP, 9);
    const [low, high] = [rim / Math.cos(FACE), neck / Math.cos(FACE)];
    a.tube([[0, -low, base + edge + 0.012], [0, -high, base + crown + 0.012]], 0.03, BRASS, 9, POLISHED);
    a.ball(0.055, [0, -low, base + edge + 0.01], BRASS, 2, POLISHED);
  });
  for (let face = 0; face < 6; face += 1) {
    a.at([0, 0, 0], [0, 0, (face / 6) * TAU], () => {
      const [wide, thin] = [rim * Math.tan(FACE), neck * Math.tan(FACE)];
      a.sheet([[[-wide, -rim, base + edge], [wide, -rim, base + edge]], [[-thin, -neck, base + crown], [thin, -neck, base + crown]]], [0, 0, base], () => ({ color: face % 2 ? PATINA : PATINA_DEEP }));
      a.box([wide * 2, 0.05, 0.1], [0, -rim + 0.005, base + edge - 0.045], COPPER, 0.014, POLISHED);
      a.box([wide * 2 - 0.12, 0.012, 0.022], [0, -rim - 0.024, base + edge - 0.045], AMBER, 0.004, LIT);
    });
    onSlope(a, face, () => {
      a.box([0.62, 0.012, 0.012], [0, 0.29, 0.006], BRASS, 0.003, POLISHED);
      if (face === 0) {
        gauge(a, 0, 0.21, 0.06, -0.8);
        buttons(a, [0, 0.02], 3, 2, 0.05);
      } else if (face === 1 || face === 4) {
        gauge(a, -0.27, -0.12, 0.09, face - 2);
        gauge(a, 0.27, -0.12, 0.09, 1.1 - face * 0.4);
        buttons(a, [-0.17, 0.1], 3, 3, 0.05);
        toggles(a, 0.2, 0.1, 4);
        toggles(a, 0, 0.23, 6);
      } else if (face === 2 || face === 5) {
        toggles(a, -0.33, -0.22, 3);
        buttons(a, [0.35, -0.2], 3, 3, 0.048);
        gauge(a, 0, 0.21, 0.065, face * 0.5 - 2);
      } else {
        gauge(a, -0.32, -0.16, 0.085, 0.5);
        a.box([0.2, 0.15, 0.05], [0.33, -0.17, 0.03], BAKELITE, 0.012, GLOSSY);
        a.quad(0.155, 0.105, [0.33, -0.17, 0.0565], GLOW, { turn: [-UP, 0, 0], ...LIT });
        a.box([0.13, 0.004, 0.002], [0.33, -0.18, 0.058], GLOW_HOT, 0, LIT);
        buttons(a, [0, 0.21], 6, 1, 0.05);
      }
    });
  }
  const ledge = base + crown;
  a.lathe([[neck + 0.06, ledge - 0.05], [neck + 0.05, ledge + 0.03], [neck - 0.02, ledge + 0.1], [ROTOR.radius + 0.06, ledge + 0.15], [ROTOR.radius + 0.01, ledge + 0.15]], [0, 0, 0], BRASS, 32, { isOpen: true, smooth: 40, ...POLISHED });
  disc(a, ROTOR.radius + 0.02, 0.01, [0, 0, ledge + 0.1], GLOW, 26, 0, LIT);
  for (let i = 0; i < 6; i += 1) a.cylinder(0.014, 1.75, [Math.sin(((i + 0.5) / 6) * TAU) * (ROTOR.radius + 0.035), -Math.cos(((i + 0.5) / 6) * TAU) * (ROTOR.radius + 0.035), ledge + 0.1], BRASS, 0.004, 9, POLISHED);
}

export function rotor(a: Carver): void {
  const { tall } = ROTOR;
  a.cylinder(0.055, tall, [0, 0, 0], GLOW_HOT, 0.02, 14, LIT);
  for (let i = 0; i < 6; i += 1) {
    const turn = (i / 6) * TAU;
    const [x, y] = [Math.sin(turn) * 0.17, Math.cos(turn) * 0.17];
    a.cylinder(0.03, tall * 0.42, [x, y, tall * 0.04], GLOW, 0.012, 11, LIT);
    a.cylinder(0.03, tall * 0.42, [x, y, tall * 0.54], GLOW, 0.012, 11, LIT);
  }
  for (const up of [0, 0.5, 0.98]) {
    disc(a, 0.235, 0.028, [0, 0, up * tall - 0.014], STEEL, 24, 0.008, POLISHED);
    a.ring(0.235, 0.012, [0, 0, up * tall], BRASS, 24, 6);
  }
}

export function valveWheel(a: Carver): void {
  a.ring(0.145, 0.019, [0, 0, 0.1], RED, 28, 9);
  for (let i = 0; i < 3; i += 1) a.box([0.27, 0.022, 0.016], [0, 0, 0.1], RED, 0.006, { turn: [0, 0, (i / 3) * Math.PI] });
  a.cylinder(0.034, 0.05, [0, 0, 0.075], BRASS, 0.01, 12, POLISHED);
  a.ball(0.02, [0.145, 0, 0.12], CREAM, 2, GLOSSY);
}

export function pairLever(a: Carver): void {
  a.cylinder(0.013, 0.24, [0, 0, 0], STEEL, 0.004, 10, POLISHED);
  a.ball(0.042, [0, 0, 0.26], AMBER, 3, LIT);
  a.ring(0.022, 0.007, [0, 0, 0.215], BRASS, 12, 5);
}

export function throttle(a: Carver): void {
  for (const side of SIDES) a.cylinder(0.014, 0.3, [side * 0.045, 0, 0], STEEL, 0.004, 10, POLISHED);
  a.cylinder(0.026, 0.19, [-0.095, 0, 0.31], BAKELITE, 0.011, 14, { turn: [0, UP, 0], ...GLOSSY });
  for (const side of SIDES) a.ball(0.03, [side * 0.1, 0, 0.31], BRASS, 2, POLISHED);
}

export function throttleBed(a: Carver): void {
  a.box([0.19, 0.34, 0.03], [0, 0, 0.02], COPPER, 0.01, POLISHED);
  for (const side of SIDES) a.box([0.018, 0.28, 0.006], [side * 0.045, 0, 0.037], BAKELITE);
}

export function selector(a: Carver): void {
  a.cylinder(0.07, 0.045, [0, 0, 0.02], BAKELITE, 0.012, 20, GLOSSY);
  a.ring(0.066, 0.008, [0, 0, 0.03], BRASS, 20, 6);
  a.box([0.016, 0.1, 0.02], [0, 0.03, 0.068], CREAM, 0.006, GLOSSY);
}

export function selectorBed(a: Carver): void {
  disc(a, 0.15, 0.016, [0, 0, 0.008], STEEL, 28, 0.005, POLISHED);
  for (let i = 0; i < 7; i += 1) {
    const turn = ((i - 3) / 7) * TAU * 0.86;
    a.ball(0.013, [Math.sin(turn) * 0.118, Math.cos(turn) * 0.118, 0.026], i % 2 ? GLOW_HOT : AMBER, 2, LIT);
  }
}

export function beacon(a: Carver): void {
  disc(a, 0.046, 0.02, [0, 0, 0], BRASS, 18, 0.006, POLISHED);
  a.ball(0.034, [0, 0, 0.026], 0xff3a22, 3, { ...LAMP, stretch: [1, 1, 1.25] });
  for (let i = 0; i < 2; i += 1) a.ring(0.043, 0.004, [0, 0, 0.026], BRASS, 16, 5, [UP, 0, (i * Math.PI) / 2], Math.PI);
}

export function pip(a: Carver): void {
  a.cylinder(0.017, 0.012, [0, 0, 0], BRASS, 0.004, 11, POLISHED);
  a.ball(0.013, [0, 0, 0.012], 0xffb020, 2, LAMP);
}

export function wallValve(a: Carver): void {
  a.box([0.92, 0.06, 1.3], [0, 0.05, 0], 0x4a3424, 0.03);
  for (const x of SIDES) for (const z of SIDES) screw(a, [x * 0.4, 0.018, z * 0.58]);
  for (const side of SIDES) {
    a.tube([[side * 0.31, -0.06, -0.62], [side * 0.31, -0.06, -0.12], [side * 0.27, -0.07, -0.03], [side * 0.14, -0.07, 0]], 0.045, COPPER, 11, POLISHED);
    a.cylinder(0.06, 0.05, [side * 0.31, -0.06, -0.36], BRASS, 0.012, 14, POLISHED);
  }
  a.tube([[0, -0.03, 0.12], [0, -0.06, 0.36], [0.16, -0.06, 0.46], [0.16, -0.06, 0.64]], 0.04, COPPER, 11, POLISHED);
  a.at([0, -0.02, 0], [UP, 0, 0], () => HARDWARE.turn(a));
  a.at([-0.24, -0.02, 0.36], [UP, 0, 0], () => gauge(a, 0, 0, 0.12, 0.9));
}

export function wallFuse(a: Carver): void {
  a.box([0.86, 0.1, 1.2], [0, 0.04, 0], 0x3a4a4a, 0.02, GLOSSY);
  a.box([0.74, 0.03, 1.08], [0, -0.02, 0], blend(PATINA_DEEP, 0, 0.3), 0.008);
  a.at([0, -0.03, 0], [UP, 0, 0], () => HARDWARE.hit(a));
  for (let i = 0; i < 6; i += 1) {
    const x = -0.28 + i * 0.112;
    a.cylinder(0.03, 0.17, [x, -0.06, 0.28], i % 3 === 1 ? AMBER : CREAM, 0.006, 12, i % 3 === 1 ? LIT : GLOSSY);
    for (const z of [0.265, 0.44]) a.cylinder(0.034, 0.025, [x, -0.06, z], BRASS, 0.005, 12, POLISHED);
    a.tube([[x, -0.045, -0.5], [x * 0.7, -0.07, -0.36], [x * 0.35, -0.055, -0.14]], 0.011, any(a, BUTTONS), 7);
  }
  a.write("DO NOT HIT", 0.055, [0, -0.045, 0.2], CREAM, [0, 0, 0], 0.005);
}

export function wallBrake(a: Carver): void {
  a.box([0.6, 0.06, 1.7], [0, 0.05, -0.12], 0x4a3424, 0.03);
  a.box([0.2, 0.1, 0.9], [0, -0.02, -0.2], IRON, 0.02);
  for (let i = 0; i < 9; i += 1) a.box([0.22, 0.02, 0.022], [0, -0.075, -0.56 + i * 0.09], BRASS, 0.004, POLISHED);
  a.box([0.34, 0.05, 0.12], [0, -0.01, -0.82], RED, 0.012, GLOSSY);
  a.write("HOLD ON", 0.052, [0, -0.04, -0.82], CREAM, [0, 0, 0], 0.005);
  a.box([0.05, 0.26, 0.05], [0, -0.1, 0.45], BRASS, 0.01, POLISHED);
}

export function brakeHandle(a: Carver): void {
  a.cylinder(0.022, 0.24, [0, 0.02, 0], STEEL, 0.006, 11, { turn: [UP, 0, 0], ...POLISHED });
  a.cylinder(0.03, 0.4, [-0.2, -0.22, 0], RED, 0.013, 14, { turn: [0, UP, 0], ...GLOSSY });
  for (const side of SIDES) a.ball(0.036, [side * 0.205, -0.22, 0], BRASS, 2, POLISHED);
}

export function alarm(a: Carver): void {
  a.lathe([[0.17, 0], [0.165, 0.02], [0.135, 0.07], [0.11, 0.15], [0.06, 0.2], [0, 0.21]], [0, 0, -0.2], BRASS, 26, { smooth: 60, ...POLISHED });
  a.ball(0.03, [0, 0, -0.2], IRON, 2);
  a.ring(0.03, 0.009, [0, 0, 0.03], BRASS, 12, 6, [UP, 0, 0]);
}

export function mallet(a: Carver): void {
  a.cylinder(0.018, 0.42, [0, 0, -0.2], 0xb98a5a, 0.006, 11);
  a.cylinder(0.062, 0.2, [-0.1, 0, 0.24], 0x2a2624, 0.018, 18, { turn: [0, UP, 0] });
  for (const side of SIDES) a.cylinder(0.064, 0.012, [side * 0.07 - 0.006, 0, 0.24], STEEL, 0.003, 18, { turn: [0, UP, 0], ...POLISHED });
}

export function hook(a: Carver): void {
  a.box([0.34, 0.03, 0.12], [0, 0.01, 0.25], 0x4a3424, 0.012);
  for (const side of SIDES) a.tube([[side * 0.05, 0, 0.25], [side * 0.05, -0.09, 0.23], [side * 0.05, -0.12, 0.27]], 0.01, BRASS, 8, POLISHED);
  a.write("IN CASE", 0.036, [0, -0.008, 0.335], CREAM, [0, 0, 0], 0.0035);
}

export function gadget(a: Carver): void {
  a.cylinder(0.012, 0.1, [0, 0, -0.07], STEEL, 0.003, 12, POLISHED);
  for (const up of [-0.055, -0.035, -0.015]) a.ring(0.0125, 0.003, [0, 0, up], BRASS, 12, 5);
  a.lathe([[0.012, 0.03], [0.017, 0.05], [0.014, 0.07]], [0, 0, 0], STEEL, 12, { isOpen: true, ...POLISHED });
  a.ball(0.015, [0, 0, 0.076], 0x54ff9a, 2, LIT);
}

export function puff(a: Carver): void {
  a.ball(0.12, [0, 0, 0], 0xf2ece2, 3, { rough: 0.16 });
  a.ball(0.085, [0.09, 0.02, 0.05], WHITE, 2, { rough: 0.16 });
  a.ball(0.08, [-0.08, -0.04, 0.04], 0xe9e2d6, 2, { rough: 0.16 });
}

export function spark(a: Carver): void {
  a.lathe([[0, -0.05], [0.012, 0], [0, 0.05]], [0, 0, 0], 0xffe08a, 5, LIT);
  a.lathe([[0, -0.03], [0.009, 0], [0, 0.03]], [0, 0, 0], 0xffb040, 5, { turn: [UP, 0, 0], ...LIT });
}

export function mounts(a: Carver): void {
  const slot = CONSOLE.post;
  for (const [face, kind] of (["hit", "pair", "turn", "hit", "pair", "turn"] as const).entries()) a.at([0, 0, 0], [0, 0, (face / 6) * TAU], () => {
    const at: Vec = [0, -slot, DAIS.height + CONSOLE.edge + (CONSOLE.rim - slot) * Math.tan(SLOPE)];
    a.at(at, [SLOPE, 0, 0], () => HARDWARE[kind](a));
    if (face !== 0) return;
    a.at([-SELECTORS_ASIDE, at[1], at[2]], [SLOPE, 0, 0], () => selectorBed(a));
    a.at([SELECTORS_ASIDE, at[1], at[2]], [SLOPE, 0, 0], () => throttleBed(a));
  });
}
