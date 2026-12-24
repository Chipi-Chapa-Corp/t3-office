import { Carver } from "../../world/carver.ts";
import { blend } from "../../world/sculptor.ts";
import { LIT, SIDES, UP } from "../../world/shopJoinery.ts";
import type { Recipes } from "../venue.ts";

const INK = 0x1c1a20;
const LEMON = 0xf6e27a;
const HORN = 0xe9b04a;
const SCARLET = 0xd8483a;
const COBALT = 0x2f6fb8;

const wing = (side: -1 | 1) => () => {
  const a = new Carver(4203, 0.03);
  a.ball(0.034, [side * 0.026, 0.008, 0], 0xffffff, 2, { stretch: [1.1, 0.75, 0.2], paint: true });
  for (const [i, turn] of [0.95, 0.68, 0.42, 0.18].entries()) {
    a.ball(0.034, [side * (0.036 + i * 0.013), 0.036 - i * 0.008, -0.001 * i], i % 2 ? INK : 0xffffff, 1, { stretch: [0.34, 1.2, 0.1], turn: [0, 0, side * (UP - turn)], paint: i % 2 === 0 });
  }
  return a;
};

export const FEATHERED = {
  neon: () => {
    const a = new Carver(4211, 0);
    a.ball(0.021, [0, 0, 0], 0x33475a, 2, { stretch: [0.46, 1.65, 0.72] });
    a.ball(0.019, [0, 0, 0.004], 0x4fe4ff, 1, { stretch: [0.58, 1.6, 0.24], glow: true });
    a.ball(0.0165, [0, 0.014, -0.006], 0xff4b3e, 1, { stretch: [0.6, 1.2, 0.3], glow: true });
    a.plate([[-0.0008, 0], [0.0008, 0], [0.0008, 0.0165], [-0.0008, 0.0165]], 0.018, [0, 0.03, -0.009], 0xbfd6dc);
    for (const side of SIDES) a.ball(0.0042, [side * 0.0078, -0.024, 0.0035], INK, 1);
    return a;
  },
  comet: () => {
    const a = new Carver(4212, 0);
    a.ball(0.05, [0, 0, 0], 0xffffff, 3, { stretch: [0.62, 1.38, 0.86], paint: true });
    a.ball(0.042, [0, -0.006, -0.012], 0xfff0d8, 2, { stretch: [0.6, 1.3, 0.7] });
    a.ball(0.03, [0, 0.008, 0.044], 0xffffff, 2, { stretch: [0.14, 1.1, 0.86], paint: true });
    for (const side of SIDES) {
      a.ball(0.0105, [side * 0.0225, -0.042, 0.006], 0xfff6e4, 1);
      a.ball(0.0072, [side * 0.0285, -0.044, 0.007], INK, 1);
      a.ball(0.022, [side * 0.036, -0.004, -0.024], 0xffffff, 1, { stretch: [0.75, 1, 0.14], turn: [0.2, side * 0.7, side * 0.4], paint: true });
    }
    a.ball(0.0075, [0, -0.071, -0.004], 0xf2a890, 1);
    return a;
  },
  comet_tail: () => {
    const a = new Carver(4213, 0);
    for (const [lean, size] of [[0.62, 0.052], [-0.62, 0.052], [0.2, 0.036], [-0.2, 0.036]] as const) a.ball(size, [0, 0.028 + size * 0.42, Math.sin(lean) * 0.036], 0xffffff, 2, { stretch: [0.1, 1.05, 0.34], turn: [lean, 0, 0], paint: true });
    return a;
  },
  plec: () => {
    const a = new Carver(4214, 0);
    a.ball(0.075, [0, -0.02, 0.026], 0x4a3f36, 3, { stretch: [0.86, 1.36, 0.5] });
    a.ball(0.046, [0, 0.105, 0.02], 0x574a3e, 2, { stretch: [0.5, 1.7, 0.5] });
    for (let i = 0; i < 12; i += 1) a.ball(0.0085, [(a.random() - 0.5) * 0.08, -0.08 + a.random() * 0.16, 0.054], 0x8a7660, 1, { stretch: [1, 1, 0.4] });
    a.ball(0.055, [0, 0.03, 0.082], 0x5f5144, 2, { stretch: [0.09, 0.95, 0.75], turn: [0.35, 0, 0] });
    a.ball(0.05, [0, 0.2, 0.026], 0x5f5144, 2, { stretch: [0.12, 0.75, 1.05] });
    for (const side of SIDES) {
      a.ball(0.048, [side * 0.075, -0.045, 0.014], 0x5f5144, 2, { stretch: [1, 0.62, 0.12], turn: [0, side * 0.2, side * 0.6] });
      a.ball(0.008, [side * 0.036, -0.09, 0.052], 0xe0b04a, 1);
    }
    a.ring(0.022, 0.009, [0, -0.088, 0.004], 0xb59a80, 12, 5);
    return a;
  },
  budgie: () => {
    const a = new Carver(4201, 0.04);
    a.ball(0.034, [0, -0.004, 0.012], 0xffffff, 3, { stretch: [0.94, 0.96, 1.42], turn: [-0.32, 0, 0], paint: true });
    a.ball(0.021, [0, 0.03, -0.042], INK, 2, { stretch: [0.5, 0.42, 2.4], turn: [0.62, 0, 0] });
    for (const side of SIDES) for (const toe of [-0.35, 0.35]) a.ball(0.006, [side * 0.012 + toe * 0.012, -0.012, -0.058], 0xd99a8c, 1, { stretch: [0.6, 1.5, 0.6] });
    return a;
  },
  budgie_head: () => {
    const a = new Carver(4202, 0.02);
    a.ball(0.026, [0, -0.003, 0.012], LEMON, 3, { stretch: [0.98, 1, 1.02] });
    for (let i = 0; i < 4; i += 1) a.ring(0.0245 - i * 0.001, 0.0011, [0, 0.0065 + i * 0.005, 0.014], INK, 12, 3, [UP - 0.25, 0, 0], Math.PI);
    a.ball(0.0085, [0, -0.0285, 0.0075], HORN, 1, { stretch: [0.75, 0.85, 1.25] });
    a.ball(0.0062, [0, -0.0265, 0.0165], 0x5a86d8, 1, { stretch: [1.4, 0.7, 0.7] });
    for (const side of SIDES) {
      a.ball(0.0062, [side * 0.019, -0.0165, 0.017], INK, 1);
      a.ball(0.0018, [side * 0.023, -0.0205, 0.0195], 0xffffff, 1, LIT);
      a.ball(0.0055, [side * 0.0165, -0.0195, 0.0005], 0x5a72d8, 1, { stretch: [0.6, 0.6, 0.9] });
    }
    return a;
  },
  budgie_left: wing(-1),
  budgie_right: wing(1),
  parrot: () => {
    const a = new Carver(4221, 0.08);
    a.ball(0.082, [0, 0, 0], SCARLET, 3, { stretch: [0.94, 0.94, 1.36], turn: [-0.3, 0, 0] });
    for (const side of SIDES) {
      a.ball(0.075, [side * 0.062, 0.03, 0.012], SCARLET, 2, { stretch: [0.36, 0.72, 0.8], turn: [-0.3, 0, side * 0.1] });
      a.ball(0.07, [side * 0.066, 0.045, -0.034], 0xf0bd3c, 2, { stretch: [0.3, 0.6, 0.72], turn: [-0.35, 0, side * 0.1] });
      a.ball(0.082, [side * 0.056, 0.07, -0.085], COBALT, 2, { stretch: [0.26, 0.46, 1.1], turn: [0.42, 0, side * -0.12] });
      a.ball(0.018, [side * 0.03, -0.03, -0.128], 0x3f3f46, 1, { stretch: [0.8, 1.6, 0.6] });
    }
    for (const [x, long, color] of [[0, 1, SCARLET], [-0.016, 0.84, COBALT], [0.016, 0.84, COBALT]] as const) a.tube([[x, 0.05, -0.07], [x * 1.4, 0.1, -0.2], [x * 1.6, 0.13, -0.2 - long * 0.18]], 0.0145, color, 6, { smooth: 70 });
    return a;
  },
  parrot_head: () => {
    const a = new Carver(4222, 0.05);
    a.ball(0.058, [0, -0.004, 0.022], SCARLET, 3, { stretch: [0.94, 1.04, 1] });
    for (const side of SIDES) {
      a.ball(0.034, [side * 0.031, -0.026, 0.02], 0xfaf1e2, 2, { stretch: [0.72, 0.82, 0.86] });
      a.ball(0.0095, [side * 0.0545, -0.028, 0.032], 0xf6d060, 1, { stretch: [0.5, 1, 1] });
      a.ball(0.0058, [side * 0.0585, -0.0295, 0.0325], INK, 1);
    }
    a.lathe([[0.03, 0], [0.027, 0.02], [0.017, 0.044], [0.006, 0.058], [0, 0.06]], [0, -0.05, 0.026], 0xefe2c8, 10, { turn: [2.25, 0, 0], smooth: 70 });
    a.ball(0.0165, [0, -0.052, -0.012], INK, 1, { stretch: [0.9, 0.8, 0.7] });
    for (const [i, lean] of [-0.3, 0, 0.3].entries()) a.ball(0.02, [lean * 0.04, 0.034, 0.066], blend(SCARLET, 0xf0bd3c, i === 1 ? 0.5 : 0.2), 1, { stretch: [0.32, 0.36, 1.2], turn: [-0.7, lean, 0] });
    return a;
  },
} satisfies Recipes;
