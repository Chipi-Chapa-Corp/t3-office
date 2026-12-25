import type { Carver } from "../../world/carver.ts";
import { blend, LAMP_CODES, type Vec } from "../../world/sculptor.ts";

const TAU = Math.PI * 2;
const UPRIGHT = Math.PI / 2;
const BRASS = 0xc39a4e;
const RUBBED = 0xe2bf74;
const WAX = 0xeee7d8;
const DIAL = 0xf0e4c8;
const INK = 0x261f1c;
const HEAT = [0xffe9a0, 0xffc04a, 0xff8a2c, 0xe8541e] as const;
const SHAPE: readonly (readonly [up: number, reach: number])[] = [[0, 0.5], [0.18, 1], [0.45, 0.72], [0.75, 0.34], [1, 0.02]];

export type Tongue = readonly [x: number, y: number, high: number, wide: number];

export function flames(a: Carver, tongues: readonly Tongue[]): void {
  for (const [i, [x, y, high, wide]] of tongues.entries()) {
    const curl = wide * (i % 2 ? 0.35 : -0.35);
    const ring = ([up, reach]: (typeof SHAPE)[number]): Vec[] =>
      Array.from({ length: 9 }, (_, k) => [x + curl * Math.sin(up * 4) + Math.cos((k / 8) * TAU) * wide * reach, y + Math.sin((k / 8) * TAU) * wide * reach * 0.7, high * up]);
    a.sheet(SHAPE.map(ring), [x, y, high * 0.4], (row) => ({ color: HEAT[row]!, code: LAMP_CODES.brake }), 80);
  }
}

export function embers(a: Carver, spots: readonly Vec[], size: number): void {
  for (const [i, spot] of spots.entries()) {
    const isHot = i % 5 !== 0 && i % 7 !== 2;
    a.ball(size * (0.9 + a.random() * 0.25), spot, isHot ? blend(0xff5a1e, 0x7a2412, a.random() * 0.7) : 0x2a2422, 1, { rough: 0.3, glow: isHot });
  }
}

export function candle(a: Carver, [x, y, z]: Vec, high: number): void {
  a.lathe([[0.05, 0], [0.056, 0.008], [0.02, 0.014], [0.013, 0.03], [0.018, 0.04], [0.02, 0.055], [0.014, 0.055]], [x, y, z], BRASS, 16, { smooth: 45 });
  a.ring(0.016, 0.0035, [x + 0.062, y, z + 0.014], BRASS, 10, 5, [UPRIGHT, 0, 0]);
  a.lathe([[0.011, 0.045], [0.011, 0.05 + high], [0.007, 0.052 + high], [0.002, 0.047 + high]], [x, y, z], WAX, 12, { smooth: 45 });
  a.tube([[x + 0.0105, y, z + 0.05 + high], [x + 0.0118, y, z + 0.02 + high], [x + 0.0112, y, z + high - 0.005]], 0.0026, WAX, 5);
  a.tube([[x, y, z + 0.046 + high], [x + 0.002, y, z + 0.062 + high]], 0.0012, INK, 4);
}

export function mantelClock(a: Carver, at: Vec, wood: { readonly plain: number; readonly dark: number }): void {
  a.at(at, [0, 0, 0], () => {
    a.box([0.2, 0.13, 0.03], [0, 0, 0.015], wood.dark, 0.008);
    a.box([0.17, 0.11, 0.2], [0, 0, 0.13], wood.plain, 0.012);
    a.lathe([[0.085, 0], [0.085, 0.11]], [0, 0.055, 0.23], wood.plain, 20, { turn: [UPRIGHT, 0, 0] });
    a.cylinder(0.062, 0.006, [0, -0.056, 0.22], DIAL, 0.001, 24, { turn: [UPRIGHT, 0, 0] });
    a.ring(0.064, 0.005, [0, -0.062, 0.22], RUBBED, 24, 5, [UPRIGHT, 0, 0]);
    a.box([0.004, 0.002, 0.045], [0, -0.064, 0.24], INK);
    a.box([0.004, 0.002, 0.03], [0.012, -0.064, 0.216], INK, 0, { turn: [0, -2, 0] });
  });
}
