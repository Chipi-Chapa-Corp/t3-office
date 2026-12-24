import type { Carver } from "../../world/carver.ts";
import { blend, type Vec } from "../../world/sculptor.ts";
import { any, BRASS, CREAM, disc, IRON, LIT, SIDES, SPINES, TAU, turned, UP, WALNUT } from "../../world/shopJoinery.ts";
import { books, pile } from "../../world/pieces/books.ts";
import { curved, GLOSSY, POLISHED } from "../../world/pieces/fittings.ts";
import { limb } from "./hall.ts";

const [LEATHER, LEATHER_DEEP, FELT, SCREEN, SCREEN_DEEP, GLOW] = [0x7c2f26, 0x57201a, 0x4a3426, 0x123038, 0x0a1a20, 0x7fe6d4] as const;
const WOOLS = [0xb8432e, 0xd9a13a, 0x6d7a3c, 0xc9b68c, 0x7a3a55, 0x8a5a34, 0x3f6470] as const;
const SCARF = { wide: 0.17, stripe: 0.09 } as const;

function scarf(a: Carver, path: readonly Vec[], sideways: Vec): void {
  const [sx, sy, sz] = sideways;
  const rows = path.map(([x, y, z], i): Vec[] => {
    const curl = Math.sin(i * 0.9) * 0.012;
    return [-1, -0.33, 0.33, 1].map((k): Vec => [x + sx * k * SCARF.wide * 0.5, y + sy * k * SCARF.wide * 0.5 - (1 - k * k) * 0.012 + curl * k, z + sz * k * SCARF.wide * 0.5]);
  });
  const wool = (row: number) => WOOLS[(Math.floor(row / 2) * 3) % WOOLS.length]!;
  a.sheet(rows, null, (row, column) => ({ color: blend(wool(row), 0, column === 1 ? 0 : 0.08) }), 75);
}

export function hatStand(a: Carver): void {
  a.lathe([[0.025, 0], [0.03, 0.4], [0.022, 0.8], [0.034, 0.86], [0.022, 0.93], [0.022, 1.72], [0.036, 1.76], [0.012, 1.86]], [0, 0, 0.06], WALNUT, 16, GLOSSY);
  for (let i = 0; i < 4; i += 1) {
    const turn = (i / 4) * TAU + 0.4;
    const [c, s] = [Math.cos(turn), Math.sin(turn)];
    a.tube(curved([[0, 0, 0.32], [c * 0.13, s * 0.13, 0.24], [c * 0.22, s * 0.22, 0.05], [c * 0.29, s * 0.29, 0.02]], 4), 0.017, WALNUT, 9, GLOSSY);
    a.tube(curved([[0, 0, 1.56], [c * 0.12, s * 0.12, 1.6], [c * 0.2, s * 0.2, 1.7], [c * 0.18, s * 0.18, 1.78]], 4), 0.013, WALNUT, 8, GLOSSY);
    a.ball(0.022, [c * 0.18, s * 0.18, 1.79], WALNUT, 2, GLOSSY);
  }
  a.at([0.02, -0.01, 1.86], [0.16, -0.12, 0], () => {
    a.lathe([[0.225, 0], [0.215, 0.012], [0.12, 0.012], [0.115, 0.05], [0.105, 0.11], [0.07, 0.125], [0, 0.112]], [0, 0, 0], FELT, 26, { smooth: 55, stretch: [1, 1.12, 1] });
    a.lathe([[0.1195, 0.014], [0.1175, 0.044]], [0, 0, 0], 0x241a14, 26, { isOpen: true, stretch: [1, 1.12, 1] });
  });
  const wound = Array.from({ length: 13 }, (_, i): Vec => [Math.cos(0.4 + i * 0.52) * (0.1 + i * 0.004), Math.sin(0.4 + i * 0.52) * (0.1 + i * 0.004), 1.58 - i * 0.012]);
  scarf(a, wound, [0, 0, 1]);
  const near = curved([[0.15, -0.12, 1.55], [0.19, -0.16, 1.2], [0.2, -0.17, 0.7], [0.22, -0.2, 0.25], [0.27, -0.28, 0.04], [0.42, -0.42, 0.022], [0.72, -0.5, 0.03], [1.05, -0.32, 0.022], [1.3, -0.46, 0.022]], 5);
  scarf(a, near, [0.62, 0.62, 0.06]);
  scarf(a, curved([[-0.14, -0.12, 1.56], [-0.18, -0.16, 1.2], [-0.19, -0.17, 0.86], [-0.2, -0.18, 0.62]], 4), [0.7, -0.6, 0]);
  for (let i = 0; i < 5; i += 1) a.tube([[1.27 + i * 0.022, -0.4 - i * 0.026, 0.022], [1.35 + i * 0.022, -0.46 - i * 0.03, 0.018]], 0.006, WOOLS[i]!, 5);
}

export function wingChair(a: Carver): void {
  for (const x of SIDES) for (const y of SIDES) a.lathe([[0.017, 0], [0.026, 0.06], [0.03, 0.14]], [x * 0.29, y * 0.27, 0], WALNUT, 12, GLOSSY);
  a.box([0.72, 0.68, 0.19], [0, 0, 0.225], LEATHER_DEEP, 0.045, GLOSSY);
  a.box([0.52, 0.58, 0.16], [0, -0.055, 0.4], LEATHER, 0.065, GLOSSY);
  a.at([0, 0.27, 0.34], [-0.2, 0, 0], () => {
    a.box([0.6, 0.16, 0.86], [0, 0.03, 0.43], LEATHER, 0.07, GLOSSY);
    for (let row = 0; row < 3; row += 1) for (let i = 0; i < 4 - (row % 2); i += 1) a.ball(0.013, [(i - (3 - (row % 2)) / 2) * 0.14, -0.052, 0.3 + row * 0.18], BRASS, 1, { ...POLISHED, stretch: [1, 0.6, 1] });
    for (const side of SIDES) a.box([0.1, 0.3, 0.44], [side * 0.33, -0.08, 0.62], LEATHER, 0.045, { turn: [0, 0, side * 0.24], ...GLOSSY });
  });
  for (const side of SIDES) {
    a.box([0.13, 0.62, 0.32], [side * 0.34, -0.02, 0.4], LEATHER, 0.05, GLOSSY);
    a.cylinder(0.078, 0.62, [side * 0.345, 0.29, 0.575], LEATHER, 0.028, 18, { turn: [UP, 0, 0], ...GLOSSY });
    a.ring(0.05, 0.007, [side * 0.345, -0.334, 0.575], BRASS, 16, 5, [UP, 0, 0]);
  }
  a.box([0.34, 0.012, 0.42], [0.02, 0.09, 0.93], 0x3f6470, 0.005, { turn: [-0.2, 0, 0.08] });
}

export function readingTable(a: Carver): void {
  a.lathe([[0.17, 0], [0.16, 0.02], [0.03, 0.05], [0.024, 0.25], [0.034, 0.3], [0.024, 0.36], [0.03, 0.52]], [0, 0, 0], WALNUT, 18, GLOSSY);
  disc(a, 0.25, 0.026, [0, 0, 0.52], WALNUT, 26, 0.008, GLOSSY);
  for (let i = 0; i < 3; i += 1) pile(a, [0.21 - i * 0.02, 0.15, 0.036], [-0.07, 0.05, 0.566 + i * 0.037], 0.9);
  turned(a, [[0.026, 0], [0.036, 0.02], [0.039, 0.075], [0.035, 0.075], [0.03, 0.06], [0, 0.058]], [0.13, -0.08, 0.546], CREAM, 16, GLOSSY);
  a.ring(0.02, 0.005, [0.172, -0.08, 0.583], CREAM, 10, 5, [UP, 0, 0]);
  a.lathe([[0.06, 0], [0.05, 0.015], [0.012, 0.03], [0.012, 0.26]], [0.05, 0.14, 0.546], BRASS, 16, POLISHED);
  a.lathe([[0.13, 0], [0.075, 0.13]], [0.05, 0.14, 0.76], 0xd98a4a, 20, { isOpen: true, ...LIT });
}

export function bookcase(a: Carver): void {
  const [wide, tall] = [1.1, 1.55];
  a.box([wide, 0.03, tall], [0, 0.13, tall / 2], blend(WALNUT, 0, 0.3));
  for (const side of SIDES) a.box([0.05, 0.3, tall], [side * (wide / 2), 0, tall / 2], WALNUT, 0.01, GLOSSY);
  for (const up of [0.05, 0.42, 0.79, 1.16, tall]) a.box([wide + (up === tall ? 0.1 : 0), up === tall ? 0.34 : 0.28, 0.035], [0, 0, up], WALNUT, 0.008, GLOSSY);
  for (const up of [0.07, 0.44, 0.81]) books(a, -wide / 2 + 0.05, wide / 2 - 0.06, 0, up, 0.3);
  a.ball(0.12, [-0.3, 0, 1.32], 0x4a7a86, 3, { ...GLOSSY });
  a.ring(0.135, 0.007, [-0.3, 0, 1.32], BRASS, 26, 6, [UP, 0.4, 0]);
  a.lathe([[0.06, 0], [0.02, 0.02]], [-0.3, 0, 1.18], BRASS, 14, POLISHED);
  pile(a, [0.22, 0.16, 0.045], [0.12, 0, 1.2], 0.5);
  pile(a, [0.2, 0.15, 0.035], [0.12, 0, 1.24], 0.8);
  a.at([0.38, 0, 1.18], [0, 0, 0], () => {
    a.lathe([[0.05, 0], [0.062, 0.02], [0.06, 0.13], [0.035, 0.15]], [0, 0, 0], 0x7a5a2c, 14, GLOSSY);
    limb(a, [[0, 0, 0.14], [0.02, 0, 0.2], [0.05, 0, 0.24]], [0.012, 0.01, 0.006], 0x6d7a3c, 0x3f4a24, 6);
  });
  for (let i = 0; i < 4; i += 1) pile(a, [0.26 - i * 0.015, 0.19, 0.05], [0.78, -0.02, 0.026 + i * 0.05], 0.8);
  a.box([0.18, 0.25, 0.045], [-0.74, 0.02, 0.13], any(a, SPINES), 0.004, { turn: [1.25, 0, 0.2] });
}

export function scannerFrame(a: Carver): void {
  a.box([1.86, 0.13, 1.2], [0, 0.07, 0], 0x2c2622, 0.05, GLOSSY);
  a.box([1.66, 0.03, 1], [0, 0, 0], SCREEN_DEEP, 0.012);
  a.quad(1.56, 0.9, [0, -0.018, 0], SCREEN, LIT);
  for (const side of SIDES) {
    a.box([1.84, 0.06, 0.07], [0, -0.01, side * 0.56], BRASS, 0.018, POLISHED);
    a.box([0.07, 0.06, 1.19], [side * 0.885, -0.01, 0], BRASS, 0.018, POLISHED);
    a.tube([[side * 0.5, 0.12, 0.5], [side * 0.5, 0.28, 0.95], [side * 0.42, 0.7, 1.35]], 0.038, IRON, 10);
    for (const z of SIDES) a.ball(0.03, [side * 0.885, -0.045, z * 0.56], BRASS, 2, POLISHED);
  }
  for (let i = 0; i < 5; i += 1) a.cylinder(0.026, 0.03, [-0.32 + i * 0.16, -0.02, -0.68], any(a, [BRASS, IRON]), 0.008, 14, { turn: [UP, 0, 0], ...POLISHED });
  a.box([0.9, 0.06, 0.1], [0, 0.03, -0.68], 0x2c2622, 0.02, GLOSSY);
}

export function counter(a: Carver): void {
  a.box([0.92, 0.09, 0.46], [0, 0.04, 0], 0x2c2622, 0.03, GLOSSY);
  for (const [x, text] of [[-0.22, "IN A ROW"], [0.22, "RECORD"]] as const) {
    a.box([0.3, 0.03, 0.25], [x, -0.012, 0.04], BRASS, 0.01, POLISHED);
    a.box([0.25, 0.012, 0.2], [x, -0.03, 0.04], 0x14110f, 0.004);
    a.write(text, 0.042, [x, -0.015, -0.15], CREAM, [0, 0, 0], 0.004, LIT);
  }
}

export const digit = (value: number) => (a: Carver): void => a.write(String(value), 0.14, [0, 0, 0], GLOW, [0, 0, 0], 0.012, LIT);
