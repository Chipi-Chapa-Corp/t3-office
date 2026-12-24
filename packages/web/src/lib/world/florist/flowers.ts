import type { Carver } from "../carver.ts";
import { blend, mix, type Vec } from "../sculptor.ts";

export const GOLDEN = 2.39996;
const TAU = Math.PI * 2;
const STEM = 0x6f8f4a;
export const FRESH = [0x557f3c, 0x86ab55] as const;
export const [CORAL, BLUSH, BUTTER, IVORY, WINE, LILAC, WHITE] = [0xe8705a, 0xf2b8ad, 0xf0c65a, 0xf6ecd8, 0x8e2f45, 0x8d7ac0, 0xffffff];
const SILVER = [0x6f9387, 0xa9c2b4] as const;
const WIDEST = 1.25;
const RIDGE = 1.05;

export type Curve = readonly (readonly [out: number, up: number, width: number])[];

export interface Bloom {
  readonly draw: (a: Carver, spin: number) => void;
  readonly leaf: "blade" | "small" | "none";
}

function petal(a: Carver, curve: Curve, turn: number, tip: number, foot: number, heart: number, isRidged: boolean): void {
  const edge = (side: number) =>
    curve.map(([out, up, width]): Vec => {
      const swing = turn + side * Math.min(WIDEST, width / 2 / Math.max(out, 0.001));
      const reach = side === 0 ? out * RIDGE : out;
      return [Math.cos(swing) * reach, Math.sin(swing) * reach, up];
    });
  const [left, middle, right] = [edge(-1), edge(0), edge(1)];
  if (!isRidged) return a.skin(left, right, [0, 0, heart], tip, { foot });
  a.skin(left, middle, [0, 0, heart], tip, { foot });
  a.skin(middle, right, [0, 0, heart], tip, { foot });
}

export function whorl(a: Carver, count: number, spin: number, curve: (i: number) => Curve, tip: number, foot: number, heart: number, isRidged = false): void {
  for (let i = 0; i < count; i += 1) petal(a, curve(i), spin + (i / count) * TAU, blend(tip, foot, a.random() * 0.22), foot, heart, isRidged);
}

const TULIP: Curve = [[0.005, 0, 0.014], [0.026, 0.008, 0.044], [0.034, 0.03, 0.058], [0.03, 0.058, 0.046], [0.024, 0.078, 0.012]];
const OPENED: Curve = [[0.005, 0, 0.014], [0.028, 0.006, 0.046], [0.041, 0.028, 0.06], [0.047, 0.054, 0.046], [0.052, 0.074, 0.01]];
const scaled = (curve: Curve, across: number, up = across): Curve => curve.map(([out, high, width]) => [out * across, high * up, width * across]);

export const tulip = (color: number, isOpen = false): Bloom => ({
  leaf: "blade",
  draw(a, spin) {
    const foot = blend(color, 0xd9d68a, 0.5);
    const outer = isOpen ? OPENED : TULIP;
    whorl(a, 3, spin + 0.5, () => scaled(TULIP, 0.86, 1.02), blend(color, 0xffffff, 0.12), foot, -0.01, true);
    whorl(a, 3, spin + 0.5 + Math.PI / 3, () => outer, color, foot, -0.01, true);
    if (isOpen) for (let i = 0; i < 6; i += 1) a.tube([[0, 0, 0.01], [Math.cos(i * 1.05) * 0.012, Math.sin(i * 1.05) * 0.012, 0.04]], 0.0025, 0x3a2b3c, 4);
  },
});

const wrapped = (layer: number, layers: number, size: number): Curve => {
  const open = layer / (layers - 1);
  const wide = size * mix(0.34, 1, open);
  const high = size * mix(1.15, 0.86, open);
  return [[wide * 0.25, 0, size * 0.4], [wide * 0.94, high * 0.3, size * mix(0.55, 1, open)], [wide, high * 0.62, size * mix(0.6, 1.1, open)], [wide * mix(0.42, 0.9, open), high * mix(1, 0.96, open), size * mix(0.34, 0.72, open)]];
};

export const ranunculus = (color: number, layers = 5, size = 0.041): Bloom => ({
  leaf: "small",
  draw(a, spin) {
    const [deep, pale] = [blend(color, 0x7a2f3a, 0.28), blend(color, 0xffffff, 0.24)];
    a.ball(size * 0.3, [0, 0, size * 0.86], 0x9fae5a, 1);
    for (let layer = 0; layer < layers; layer += 1) whorl(a, 9 - layers + layer, spin + layer * 0.7, () => wrapped(layer, layers, size * (1 + (a.random() - 0.5) * 0.07)), layer % 2 ? color : pale, deep, -size * 0.7, layers > 3);
  },
});

export const rose = (color: number, isFine = false): Bloom => ({
  leaf: "small",
  draw(a, spin) {
    const deep = blend(color, 0x5a1f2c, 0.42);
    const curled = (size: number): Curve => [[size * 0.2, 0, size * 0.5], [size * 0.86, size * 0.34, size * 1.05], [size, size * 0.86, size * 1.2], [size * 1.22, size * 1.06, size * 0.8], [size * 1.3, size * 0.96, size * 0.3]];
    for (let layer = 0; layer < 4; layer += 1) whorl(a, 3, spin + layer * 1.1, () => wrapped(layer, 6, 0.042), blend(color, deep, 0.4 - layer * 0.1), deep, -0.02, isFine);
    whorl(a, 5, spin, () => curled(0.036), color, deep, -0.05, isFine);
    whorl(a, 5, spin + 0.7, () => scaled(curled(0.042), 1, 0.8), blend(color, 0xffffff, 0.14), deep, -0.06, isFine);
    whorl(a, 5, spin, () => [[0.006, -0.002, 0.012], [0.026, -0.002, 0.014], [0.046, -0.014, 0.002]], FRESH[1], FRESH[0], 0.06);
  },
});

export const daisy = (color: number): Bloom => ({
  leaf: "small",
  draw(a, spin) {
    whorl(a, 13, spin, (i) => [[0.01, 0, 0.007], [0.028, 0.004 + (i % 3) * 0.002, 0.014], [0.044, 0.001 - (i % 2) * 0.004, 0.009]], color, blend(color, 0xc9c48a, 0.35), -0.16);
    a.ball(0.0145, [0, 0, 0.003], 0xe5a92c, 2, { stretch: [1, 1, 0.55], foot: 0xb9761c });
  },
});

export const button = (color: number): Bloom => ({ leaf: "none", draw: (a) => a.ball(0.021, [0, 0, 0.018], color, 2, { rough: 0.05, foot: blend(color, 0x8a5a12, 0.45) }) });

export const spire = (color: number, length = 0.2): Bloom => ({
  leaf: "small",
  draw(a, spin) {
    a.tube([[0, 0, 0], [0, 0, length]], 0.003, STEM, 4);
    for (let i = 0; i < 20; i += 1) {
      const share = i / 20;
      const [turn, size] = [spin + i * GOLDEN, mix(0.025, 0.007, share ** 1.6)];
      a.at([Math.cos(turn) * size * 0.8, Math.sin(turn) * size * 0.8, share * length], [1.05 - share * 0.5, 0, turn + Math.PI / 2], () => {
        whorl(a, 4, i, () => [[0.002, 0, size * 0.5], [size * 0.7, size * 0.2, size], [size * 1.05, size * 0.12, size * 0.34]], blend(color, 0xffffff, a.random() * 0.25), blend(color, 0xffffff, 0.55), -0.05);
      });
    }
  },
});

export const cloud = (color: number): Bloom => ({
  leaf: "none",
  draw(a, spin) {
    for (let i = 0; i < 6; i += 1) {
      const turn = spin + i * GOLDEN;
      const top: Vec = [Math.cos(turn) * 0.03 * Math.sqrt(i / 2), Math.sin(turn) * 0.03 * Math.sqrt(i / 2), 0.03 + a.random() * 0.05];
      a.tube([[0, 0, -0.03], top], 0.0014, 0x8fa87a, 3);
      a.ball(0.0085, top, color, 1);
      a.ball(0.0065, [top[0] + 0.014 * Math.cos(i * 3), top[1] + 0.014 * Math.sin(i * 3), top[2] - 0.012], color, 1);
    }
  },
});

export function eucalyptus(a: Carver, path: readonly [Vec, Vec, Vec], size = 0.03): void {
  a.tube(path, 0.0032, 0x8a6a58, 5);
  const spot = (t: number): Vec => [0, 1, 2].map((axis) => mix(mix(path[0][axis]!, path[1][axis]!, t), mix(path[1][axis]!, path[2][axis]!, t), t)) as unknown as Vec;
  for (let i = 0; i < 11; i += 1) {
    const t = 0.24 + (i / 10) * 0.74;
    const across = size * mix(1, 0.42, t ** 2);
    for (const side of [0, Math.PI]) {
      a.at(spot(t), [0.5 + a.random() * 0.35, 0, i * 1.45 + side], () => {
        const round = Array.from({ length: 9 }, (_, k): Vec => [Math.sin((k / 9) * TAU) * across, across * 1.02 - Math.cos((k / 9) * TAU) * across, 0.12 * across * Math.cos((k / 9) * TAU * 2)]);
        const tone = blend(SILVER[0], SILVER[1], a.random() * 0.75 + (i > 7 ? 0.25 : 0));
        const [left, right] = [[round[0]!, round[1]!, round[2]!, round[3]!, round[4]!], [round[0]!, round[8]!, round[7]!, round[6]!, round[5]!]];
        a.skin(right, left, [0, across, -across * 1.6], tone);
      });
    }
  }
}

export interface Bunch {
  readonly blooms: readonly Bloom[];
  readonly from: Vec;
  readonly spread: number;
  readonly height: number;
  readonly dome: number;
  readonly lean: number;
  readonly foot: number;
}

export function bunch(a: Carver, { blooms, from, spread, height, dome, lean, foot }: Bunch): void {
  blooms.forEach((bloom, i) => {
    const share = Math.sqrt((i + 0.35) / blooms.length);
    const turn = i * GOLDEN + 0.4;
    const [x, y] = [Math.cos(turn), Math.sin(turn)];
    const head: Vec = [from[0] + x * spread * share, from[1] + y * spread * share, from[2] + height - dome * share * share + (a.random() - 0.5) * 0.03];
    const root: Vec = [from[0] - x * foot * share, from[1] - y * foot * share, from[2]];
    const middle: Vec = [mix(root[0], head[0], 0.42), mix(root[1], head[1], 0.42), mix(root[2], head[2], 0.55)];
    a.tube([root, middle, head], bloom.leaf === "blade" ? 0.0048 : 0.0036, blend(STEM, FRESH[1], a.random() * 0.6), 5);
    a.at(head, [lean * share, 0, turn + Math.PI / 2], () => bloom.draw(a, a.random() * TAU));
    if (bloom.leaf === "blade") a.leaf(height * 0.62, 0.042, [mix(root[0], middle[0], 0.7), mix(root[1], middle[1], 0.7), mix(root[2], middle[2], 0.7)], [1.18, 0, turn - Math.PI / 2 + 0.5], FRESH[1], FRESH[0], 0);
    if (bloom.leaf === "small") for (const k of i % 2 ? [0.45, 0.72] : [0.6]) a.leaf(0.075, 0.03, [mix(middle[0], head[0], k), mix(middle[1], head[1], k), mix(middle[2], head[2], k)], [0.5, 0, turn + k * 7], FRESH[1], FRESH[0], 0);
  });
}
