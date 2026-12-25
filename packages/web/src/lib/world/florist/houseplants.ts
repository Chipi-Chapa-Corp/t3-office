import type { Carver } from "../carver.ts";
import { blend, mix, type Vec } from "../sculptor.ts";
import { type Curve, FRESH, GOLDEN, whorl } from "./flowers.ts";

const TAU = Math.PI * 2;
const SOIL = 0x3d2c22;
const GLOSSY = [0x2f5f39, 0x5a9150] as const;
const DUSTY = [0x5d8a78, 0xa9c8ae] as const;

export function pot(a: Carver, radius: number, height: number, color: number, sides = 20): void {
  const foot = blend(color, 0x2a1d16, 0.3);
  a.lathe([[radius * 0.86, 0], [radius * 0.98, 0.006], [radius * 1.02, 0.022], [radius * 0.94, 0.022]], [0, 0, 0], blend(color, 0xffffff, 0.08), sides, { smooth: 50, foot });
  a.lathe([[radius * 0.7, 0.012], [radius * 0.92, height * 0.76], [radius * 0.93, height * 0.78], [radius * 1.02, height * 0.785], [radius * 1.04, height * 0.99], [radius, height], [radius * 0.93, height * 0.985], [radius * 0.9, height * 0.84]], [0, 0, 0], color, sides, { isOpen: true, smooth: 48, foot });
  a.lathe([[radius * 0.91, 0], [radius * 0.5, 0.008], [0, 0.012]], [0, 0, height * 0.86], SOIL, sides, { isOpen: true, smooth: 80 });
}

function splitLeaf(a: Carver, at: Vec, turn: Vec, long: number, tone: number): void {
  const rows = 9;
  a.at(at, turn, () => {
    const grid = Array.from({ length: rows + 1 }, (_, row) => {
      const t = row / rows;
      const half = long * 0.46 * Math.sin(Math.PI * Math.min(1, t * 0.86 + 0.14)) ** 0.62;
      return [-1, -0.42, 0, 0.42, 1].map((side): Vec => [side * half, long * (t - 0.12 * Math.abs(side) * (1 - t)), -0.34 * long * t * t + 0.12 * half * Math.abs(side) + (side === 0 ? -0.004 : 0)]);
    });
    a.sheet(grid, [0, long * 0.5, -long], (row, column) => (row > 1 && row < rows - 1 && row % 2 === 0 && (column === 0 || column === 3) ? null : { color: blend(tone, GLOSSY[1], column === 1 || column === 2 ? 0.34 : 0.1) }), 70);
    a.tube([[0, 0, -0.004], [0, long * 0.5, -0.09 * long], [0, long * 0.94, -0.3 * long]], 0.0022, 0x9dba74, 4);
  });
}

export function monstera(a: Carver, height: number): void {
  for (let i = 0; i < 8; i += 1) {
    const [turn, share] = [i * GOLDEN, i / 7];
    const [reach, top] = [0.08 + 0.09 * (1 - share), height * mix(0.35, 1, share)];
    const tip: Vec = [Math.cos(turn) * reach, Math.sin(turn) * reach, top];
    a.tube([[Math.cos(turn) * 0.012, Math.sin(turn) * 0.012, 0], [tip[0] * 0.45, tip[1] * 0.45, top * 0.62], tip], 0.0046, 0x6f9552, 5);
    splitLeaf(a, tip, [0.28 - 0.5 * (1 - share), 0, turn - Math.PI / 2 + (a.random() - 0.5) * 0.5], mix(0.24, 0.17, share), GLOSSY[0]);
  }
}

export function rosette(a: Carver, radius: number): void {
  for (let layer = 0; layer < 5; layer += 1) {
    const out = radius * mix(0.24, 1, layer / 4);
    const up = radius * mix(0.62, 0.12, layer / 4);
    const curve: Curve = [[out * 0.12, 0.004, radius * 0.16], [out * 0.62, up * 0.5, radius * 0.4], [out * 0.92, up * 0.9, radius * 0.34], [out, up * 1.2, 0.002]];
    whorl(a, 5 + layer, layer * 0.62, () => curve, blend(DUSTY[1], 0xd98f86, layer / 9), DUSTY[0], -radius * 0.7, true);
  }
}

export function orchid(a: Carver, height: number, color: number): void {
  for (const [i, turn] of [0.3, 2.2, 3.7, 5.3].entries()) a.leaf(0.17 + i * 0.012, 0.062, [0, 0, 0.004], [0.52, 0, turn], GLOSSY[1], GLOSSY[0], 0);
  const spot = (t: number): Vec => [0.16 * t * t, 0, height * Math.sin(Math.min(1, t * 1.06) * 1.72)];
  a.tube([0, 0.2, 0.4, 0.6, 0.8, 1].map(spot), 0.0034, 0x71894c, 5);
  a.tube([[-0.004, 0.004, 0], [0.012, 0.004, height * 0.86]], 0.0028, 0xb98b54, 5);
  for (let i = 0; i < 6; i += 1) {
    const [x, y, z] = spot(0.52 + i * 0.09);
    a.at([x + 0.006, y + (i % 2 ? 0.024 : -0.024), z], [1.25, 0, (i % 2 ? Math.PI : 0) + 0.5], () => {
      const size = 0.034 - i * 0.0025;
      whorl(a, 3, Math.PI / 2, () => [[0.002, 0, size * 0.4], [size * 0.7, 0.003, size * 0.85], [size * 1.15, 0, size * 0.2]], color, blend(color, 0xffffff, 0.4), -0.09);
      whorl(a, 2, 0, () => [[0.002, 0.002, size * 0.5], [size * 0.66, 0.005, size * 1.5], [size * 1.1, 0.002, size * 0.7]], color, blend(color, 0xffffff, 0.4), -0.09);
      a.ball(size * 0.24, [0, -size * 0.16, 0.006], 0x9a2f5c, 1, { stretch: [1, 1.4, 1] });
      a.ball(0.0035, [0, 0.002, 0.012], 0xf0c65a, 1);
    });
  }
}

export function trailing(a: Carver, radius: number, falls: readonly number[], tones: readonly [number, number] = FRESH): void {
  for (const [i, fall] of falls.entries()) {
    const turn = (i / falls.length) * TAU + a.random() * 0.4;
    const spot = (t: number): Vec => {
      const over = Math.min(1, t * 3);
      const out = radius * (0.35 + 0.78 * over) + 0.012 * Math.sin(t * 9 + i);
      return [Math.cos(turn + 0.1 * Math.sin(t * 7)) * out, Math.sin(turn + 0.1 * Math.sin(t * 7)) * out, 0.03 * Math.sin(over * Math.PI) - fall * Math.max(0, t - 0.22)];
    };
    a.tube([0, 0.12, 0.25, 0.45, 0.7, 1].map(spot), 0.002, blend(tones[0], 0x6b4f38, 0.4), 4);
    const count = 4 + Math.round(fall * 26);
    for (let k = 1; k <= count; k += 1) {
      const at = spot(k / count);
      a.leaf(0.05 - 0.018 * (k / count), 0.036 - 0.012 * (k / count), at, [-0.5 - a.random() * 0.5, 0, turn - Math.PI / 2 + (k % 2 ? 0.9 : -0.9)], blend(tones[1], 0xffffff, a.random() * 0.12), tones[0], 0);
    }
  }
}

export function frond(a: Carver, long: number, at: Vec, lift: number, turn: number): void {
  const spot = (t: number): Vec => {
    const out = long * t;
    return [at[0] + Math.cos(turn) * out * Math.cos(lift * (1 - t)), at[1] + Math.sin(turn) * out * Math.cos(lift * (1 - t)), at[2] + Math.sin(lift) * out * (1 - t) * 1.3 - long * 0.62 * t * t];
  };
  a.tube([0, 0.25, 0.5, 0.75, 1].map(spot), 0.0022, 0x7d9a55, 4);
  for (let k = 1; k < 13; k += 1) {
    const t = 0.12 + (k / 13) * 0.88;
    const size = long * 0.27 * Math.sin(Math.PI * Math.min(1, t * 0.9 + 0.12)) ** 0.8;
    for (const side of [-1, 1]) a.leaf(size, size * 0.24, spot(t), [-0.55 * t, 0, turn - Math.PI / 2 + side * 1.08], FRESH[1], blend(FRESH[0], 0x2f5f39, 0.35), 0);
  }
}
