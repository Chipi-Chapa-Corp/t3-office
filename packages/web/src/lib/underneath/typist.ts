import type { Carver } from "../world/carver.ts";
import { SIDES } from "../world/shopJoinery.ts";

const [PAIL, WATER, PINE, STRAND] = [0x5d7480, 0x39454a, 0x8a6a44, 0xcfc6ae] as const;
const [ROBE, FOLD, VOID, DESK, IRON, PAPER, WAX, FLAME] = [0x3b2a26, 0x2a1d1b, 0x040404, 0x3f2c1f, 0x1c1d20, 0xd9cfb4, 0xe0d2ae, 0xffb35a] as const;

export function hooded(a: Carver, detail: 1 | 2 = 2): void {
  a.lathe([[0.3, 0], [0.27, 0.25], [0.24, 0.5], [0.23, 0.72], [0.13, 0.9], [0.09, 0.98]], [0, 0.08, 0.02], ROBE, 9, { smooth: 60 });
  a.ball(0.15, [0, 0.03, 1.1], ROBE, detail, { stretch: [0.92, 1.05, 1.18] });
  a.ball(0.112, [0, -0.045, 1.085], VOID, 1, { stretch: [0.85, 1, 1.05] });
  for (const side of SIDES) a.tube([[side * 0.2, 0.05, 0.82], [side * 0.25, -0.12, 0.66], [side * 0.09, -0.34, 0.8]], 0.052, FOLD, 6);
}

export function writingDesk(a: Carver, isPlain = false): void {
  a.box([0.92, 0.52, 0.045], [0, -0.44, 0.72], DESK, 0.01);
  for (const side of SIDES) a.box([0.05, 0.46, 0.7], [side * 0.41, -0.44, 0.35], DESK);
  typewriter(a, [0, -0.44, 0.745], isPlain);
  a.cylinder(0.022, 0.1, [0.34, -0.5, 0.742], WAX, 0, 7);
  a.lathe([[0.004, 0], [0.024, 0.03], [0.017, 0.066], [0.001, 0.115]], [0.34, -0.5, 0.845], FLAME, 6, { glow: true });
}

export function typewriter(a: Carver, at: readonly [number, number, number], isPlain = false): void {
  a.at(at, [0, 0, 0], () => {
    a.box([0.3, 0.26, 0.07], [0, 0, 0.035], IRON, 0.015);
    a.box([0.28, 0.12, 0.09], [0, -0.05, 0.11], IRON, 0.02);
    a.cylinder(0.026, 0.36, [-0.18, -0.07, 0.175], 0x33363c, 0, 9, { turn: [0, Math.PI / 2, 0] });
    a.box([0.21, 0.004, 0.17], [0, -0.09, 0.27], PAPER, 0, { turn: [0.16, 0, 0] });
    for (let row = 0; row < 3; row += 1) if (isPlain) a.box([0.21, 0.018, 0.01], [0, 0.045 + row * 0.026, 0.083 - row * 0.008], PAPER);
    else for (let key = 0; key < 7; key += 1) a.cylinder(0.01, 0.008, [(key - 3) * 0.032, 0.045 + row * 0.026, 0.078 - row * 0.008], PAPER, 0, 5);
  });
}

export function mop(a: Carver): void {
  a.lathe([[0.11, 0], [0.145, 0.26]], [0, 0, 0], PAIL, 14, { smooth: 60, isOpen: true });
  a.cylinder(0.128, 0.01, [0, 0, 0.19], WATER, 0, 14);
  a.tube([[0.02, 0.02, 0.12], [0.09, 0.17, 1.42]], 0.014, PINE, 6);
  for (let i = 0; i < 9; i += 1) a.tube([[0.02, 0.02, 0.26], [0.02 + Math.cos(i) * 0.06, 0.02 + Math.sin(i) * 0.06, 0.13]], 0.016, STRAND, 4);
}
