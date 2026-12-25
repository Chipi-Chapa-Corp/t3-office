import { Carver } from "../../../world/carver.ts";
import { blend, type Vec } from "../../../world/sculptor.ts";
import { candle, embers, flames, mantelClock } from "../fire.ts";

const PAIR = [-1, 1] as const;
const UPRIGHT = Math.PI / 2;
const MARBLE = { pale: 0xd6cfc0, vein: 0xa79f90 } as const;
const IRON = 0x2b2d32;
const BRASS = 0xc79a4b;
const SOOT = 0x17120f;
const GLAZE = { sea: 0x3f7f80, cream: 0xe9dfc6 } as const;
const MAHOGANY = { plain: 0x6b3526, dark: 0x3f1f18 } as const;
const FACING = { turn: [UPRIGHT, 0, 0] } as const;
const ARCH = { half: 0.3, spring: 0.52, steps: 14 } as const;
const MOUTH = { half: 0.48, top: 1.02 } as const;

function rosette(a: Carver, at: Vec, size: number): void {
  a.lathe([[0, 0.02], [size * 0.3, 0.026], [size * 0.42, 0.014], [size * 0.8, 0.018], [size, 0.004], [size, 0]], at, MARBLE.pale, 16, { ...FACING, smooth: 50 });
}

function castIron(a: Carver): void {
  const bow = Array.from({ length: ARCH.steps + 1 }, (_, i) => {
    const angle = Math.PI * (1 - i / ARCH.steps);
    return [Math.cos(angle) * ARCH.half, ARCH.spring + Math.sin(angle) * ARCH.half] as const;
  });
  const inner = [[-ARCH.half, 0.04] as const, ...bow, [ARCH.half, 0.04] as const];
  const outer = inner.map(([x, up], i) => {
    if (i === 0 || i === inner.length - 1) return [Math.sign(x) * MOUTH.half, up] as const;
    const reach = Math.min(MOUTH.half / Math.max(Math.abs(x), 0.001), (MOUTH.top - 0.3) / Math.max(up - 0.3, 0.001));
    return [x * reach, 0.3 + (up - 0.3) * reach] as const;
  });
  const stand = (line: typeof inner, y: number) => line.map(([x, up]): Vec => [x, y, up]);
  a.sheet([stand(outer, -0.2), stand(inner, -0.2)], [0, 1, 0.5], () => ({ color: IRON }));
  a.sheet([stand(inner, -0.2), stand(inner, -0.02)], [0, -0.1, 40], () => ({ color: SOOT }), 60);
  a.quad(ARCH.half * 2, 0.9, [0, -0.025, 0.42], SOOT);
  a.tube(stand(inner, -0.205), 0.013, blend(IRON, 0xffffff, 0.12), 7);
  for (const s of PAIR) for (let i = 0; i < 4; i += 1) {
    const up = 0.16 + i * 0.155;
    a.box([0.13, 0.012, 0.145], [s * 0.392, -0.205, up], i % 2 ? GLAZE.cream : GLAZE.sea, 0.004);
    a.at([s * 0.392, -0.213, up], [0, Math.PI / 4, 0], () => a.box([0.055, 0.004, 0.055], [0, 0, 0], i % 2 ? GLAZE.sea : GLAZE.cream, 0.002));
  }
}

function surround(a: Carver): void {
  for (const s of PAIR) {
    a.box([0.3, 0.32, 0.16], [s * 0.62, -0.16, 0.12], MARBLE.pale, 0.014);
    a.box([0.25, 0.27, 0.8], [s * 0.62, -0.135, 0.6], MARBLE.pale, 0.012);
    a.box([0.18, 0.016, 0.66], [s * 0.62, -0.272, 0.6], blend(MARBLE.pale, MARBLE.vein, 0.35), 0.007);
    for (const x of [-0.055, 0, 0.055]) a.tube([[s * 0.62 + x, -0.28, 0.32], [s * 0.62 + x, -0.28, 0.88]], 0.016, MARBLE.pale, 8);
    a.box([0.29, 0.31, 0.05], [s * 0.62, -0.155, 1.02], MARBLE.pale, 0.014);
    a.box([0.26, 0.28, 0.17], [s * 0.62, -0.14, 1.12], MARBLE.pale, 0.01);
    rosette(a, [s * 0.62, -0.28, 1.12], 0.06);
    a.tube(Array.from({ length: 9 }, (_, i): Vec => [s * (0.52 - i * 0.047), -0.262, 1.155 - 0.075 * Math.sin((i / 8) * Math.PI)]), 0.014, MARBLE.pale, 7);
    for (let i = 1; i < 8; i += 1) a.ball(0.019, [s * (0.52 - i * 0.047), -0.272, 1.15 - 0.075 * Math.sin((i / 8) * Math.PI)], blend(MARBLE.pale, MARBLE.vein, 0.2), 1, { stretch: [1, 0.6, 1], smooth: 80 });
  }
  a.box([1, 0.25, 0.17], [0, -0.125, 1.12], blend(MARBLE.pale, MARBLE.vein, 0.18), 0.008);
  rosette(a, [0, -0.25, 1.13], 0.05);
  a.box([1.58, 0.34, 0.035], [0, -0.17, 1.222], MARBLE.pale, 0.012);
  a.box([1.7, 0.39, 0.045], [0, -0.195, 1.262], MARBLE.pale, 0.016);
}

function grate(a: Carver): void {
  for (const up of [0.13, 0.19, 0.25, 0.31]) a.tube(Array.from({ length: 7 }, (_, i): Vec => [-0.27 + i * 0.09, -0.2 - 0.07 * Math.sin((i / 6) * Math.PI), up]), 0.009, IRON, 6);
  for (const s of PAIR) {
    a.tube([[s * 0.27, -0.2, 0.03], [s * 0.27, -0.2, 0.36]], 0.013, IRON, 8);
    a.lathe([[0.012, 0], [0.02, 0.008], [0.012, 0.018], [0.022, 0.034], [0.012, 0.054], [0, 0.06]], [s * 0.27, -0.2, 0.36], BRASS, 12, { smooth: 60 });
  }
  embers(a, Array.from({ length: 13 }, (_, i): Vec => [-0.2 + (i % 5) * 0.1, -0.21 + Math.floor(i / 5) * 0.07, 0.17 + (i % 3) * 0.035]), 0.05);
}

function fender(a: Carver): void {
  const round = (up: number): Vec[] => [[-0.82, -0.08, up], [-0.82, -0.5, up], [-0.74, -0.58, up], [0.74, -0.58, up], [0.82, -0.5, up], [0.82, -0.08, up]];
  a.box([1.72, 0.62, 0.035], [0, -0.31, 0.018], 0x55585c, 0.01);
  for (const [up, thick] of [[0.06, 0.013], [0.19, 0.016]] as const) a.tube(round(up), thick, BRASS, 8);
  for (let i = 0; i < 17; i += 1) a.tube([[-0.72 + i * 0.09, -0.58, 0.06], [-0.72 + i * 0.09, -0.58, 0.19]], 0.005, BRASS, 5);
  for (const s of PAIR) a.ball(0.028, [s * 0.78, -0.54, 0.215], BRASS, 2, { smooth: 80 });
}

function mantelshelf(a: Carver): void {
  mantelClock(a, [0, -0.17, 1.285], MAHOGANY);
  for (const s of PAIR) candle(a, [s * 0.36, -0.18, 1.285], s > 0 ? 0.15 : 0.11);
  a.lathe([[0.03, 0], [0.036, 0.008], [0.03, 0.016], [0.062, 0.07], [0.066, 0.1], [0.045, 0.15], [0.026, 0.175], [0.036, 0.2], [0.03, 0.2], [0.02, 0.17]], [0.62, -0.18, 1.285], GLAZE.cream, 20, { smooth: 60 });
  a.ring(0.066, 0.0028, [0.62, -0.18, 1.385], GLAZE.sea, 24, 5);
  for (let i = 0; i < 9; i += 1) {
    const [lean, turn] = [0.05 + a.random() * 0.09, i * 2.4];
    const tip: Vec = [0.62 + Math.cos(turn) * lean, -0.18 + Math.sin(turn) * lean * 0.8, 1.72 + a.random() * 0.1];
    a.tube([[0.62, -0.18, 1.46], [0.62 + Math.cos(turn) * lean * 0.4, -0.18 + Math.sin(turn) * lean * 0.3, 1.6], tip], 0.0028, 0xb39a5e, 4);
    a.ball(0.014, tip, 0xcdb478, 1, { stretch: [0.7, 0.7, 2.4], smooth: 80 });
  }
}

function hearth(): Carver {
  const a = new Carver(1706, 0.3);
  castIron(a);
  surround(a);
  grate(a);
  fender(a);
  mantelshelf(a);
  return a;
}

function fire(): Carver {
  const a = new Carver(1712, 0);
  flames(a, [[-0.16, -0.14, 0.2, 0.05], [-0.07, -0.18, 0.3, 0.065], [0.02, -0.13, 0.36, 0.07], [0.1, -0.18, 0.27, 0.06], [0.17, -0.14, 0.18, 0.045]]);
  return a;
}

export const HEARTH_MODELS = { seat_fireplace: hearth, seat_fire: fire };
