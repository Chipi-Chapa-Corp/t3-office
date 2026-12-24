import * as THREE from "three";
import type { Carver } from "../carver.ts";
import { blend, mix, type Vec } from "../sculptor.ts";

const [BAKED, CRUMB, FLOUR, SALT] = [0x7d4220, 0xf2dcae, 0xf5ead6, 0xfbf8f0];
const TAU = Math.PI * 2;

type Top = (x: number, y: number) => number;
type Path = readonly (readonly [x: number, y: number])[];

const browned = (color: number, height: number): number => blend(blend(BAKED, color, 0.35 + height * 1.5), BAKED, Math.max(0, height - 0.8) * 0.7);

export const smoothed = (points: readonly Vec[], count: number, isClosed = false): Vec[] =>
  new THREE.CatmullRomCurve3(points.map((point) => new THREE.Vector3(...point)), isClosed).getPoints(count).map(({ x, y, z }): Vec => [x, y, z]);

interface Rolled {
  readonly radius: (share: number) => number;
  readonly color: (share: number, height: number) => number;
  readonly sides?: number;
  readonly flat?: number;
}

export function rolled(a: Carver, path: readonly Vec[], { radius, color, sides = 10, flat = 0.55 }: Rolled): void {
  const last = path.length - 1;
  const rows = path.map(([x, y, z], i): Vec[] => {
    const [from, to] = [path[Math.max(0, i - 1)]!, path[Math.min(last, i + 1)]!];
    const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
    const [side, back] = [-(to[1] - from[1]) / length, (to[0] - from[0]) / length];
    const r = radius(i / last);
    return Array.from({ length: sides + 1 }, (_, k) => {
      const angle = (k / sides) * TAU - Math.PI / 2;
      return [x + side * Math.cos(angle) * r, y + back * Math.cos(angle) * r, z + r * Math.max(-flat, Math.sin(angle))];
    });
  });
  a.sheet(rows, null, (row, column) => ({ color: color((row + 0.5) / last, Math.max(0, Math.sin(((column + 0.5) / sides) * TAU - Math.PI / 2))) }), 70);
}

function slash(a: Carver, top: Top, path: Path, width: number, crumb = CRUMB): void {
  const last = path.length - 1;
  const across = [[-1, -0.002], [-0.78, 0.0045], [-0.42, 0.0012], [0.3, 0.0022], [0.8, 0.003], [1, -0.002]] as const;
  const rows = path.map(([x, y], i): Vec[] => {
    const [from, to] = [path[Math.max(0, i - 1)]!, path[Math.min(last, i + 1)]!];
    const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
    const open = 0.12 + 0.88 * Math.sin((i / last) * Math.PI);
    return across.map(([share, lift]) => {
      const [px, py] = [x + ((to[1] - from[1]) / length) * share * width * 0.5 * open, y - ((to[0] - from[0]) / length) * share * width * 0.5 * open];
      return [px, py, top(px, py) + (lift > 0 ? 0.0012 + lift * open : lift)];
    });
  });
  a.sheet(rows, [path[last >> 1]![0], path[last >> 1]![1], -0.4], (_, column) => ({ color: column < 2 ? blend(BAKED, 0xc98a45, column * 0.4) : column === 4 ? 0xc98a45 : crumb }), 50);
}

const straight = ([x0, y0]: readonly [number, number], [x1, y1]: readonly [number, number], bow = 0, steps = 6): Path =>
  Array.from({ length: steps + 1 }, (_, i) => {
    const [t, out] = [i / steps, Math.sin((i / steps) * Math.PI) * bow];
    return [mix(x0, x1, t) + (y1 - y0) * out, mix(y0, y1, t) - (x1 - x0) * out] as const;
  });

const WAIST = 0.32;
const domed = (share: number): number => WAIST + (1 - WAIST) * Math.sqrt(Math.max(0, 1 - share ** 2.4));

function mound(a: Carver, radius: number, high: number, color: number, isFloured: boolean): Top {
  const sides = 22;
  const rings = [[0, 0], [0.84, 0], [0.96, 0.1], ...[1, 0.985, 0.94, 0.87, 0.78, 0.67, 0.55, 0.42, 0.28, 0.14, 0].map((share) => [share, domed(share)] as const)] as const;
  const rows = rings.map(([share, up]) => Array.from({ length: sides + 1 }, (_, i): Vec => [Math.cos((i / sides) * TAU) * share * radius, Math.sin((i / sides) * TAU) * share * radius, up * high]));
  a.sheet(rows, [0, 0, high * WAIST], (row) => ({ color: isFloured && row > 3 && row % 2 === 0 ? blend(color, FLOUR, 0.62) : browned(color, rings[row]![1]) }), 70);
  return (x, y) => high * domed(Math.min(1, Math.hypot(x, y) / radius));
}

interface Loaf {
  readonly long: number;
  readonly wide: number;
  readonly high: number;
  readonly color: number;
  readonly blunt: number;
  readonly square?: number;
  readonly sides?: number;
  readonly rows?: number;
  readonly cutAt?: number;
}

const power = (value: number, square: number): number => Math.sign(value) * Math.abs(value) ** square;
const roundOf = (corner: number, sides: number): number => (corner / sides) * TAU - Math.PI / 2;
const above = (high: number, up: number): number => high * (up > 0 ? 1 - WAIST : WAIST * 1.4) * up;

const sectionOf = ({ wide, high, square = 1, sides = 14 }: Pick<Loaf, "wide" | "high" | "square" | "sides">): Path =>
  Array.from({ length: sides + 1 }, (_, k) => [power(Math.cos(roundOf(k, sides)), square) * wide * 0.5, above(high, power(Math.sin(roundOf(k, sides)), square))] as const);

const ringOf = (section: Path, y: number, core: number, share: number): Vec[] => section.map(([x, z]) => [x * share, y, Math.max(0, core + z * share)]);

function log(a: Carver, loaf: Loaf): Top {
  const { long, wide, high, color, blunt, square = 1, sides = 14, rows = 12, cutAt = long } = loaf;
  const tiltOf = (row: number) => (row / rows - 0.5) * Math.PI;
  const reach = (row: number) => power(Math.sin(tiltOf(row)), 2 / blunt) * long * 0.5;
  const section = sectionOf(loaf);
  const rings = Array.from({ length: rows + 1 }, (_, row) => ringOf(section, Math.min(cutAt, reach(row)), high * WAIST, Math.cos(tiltOf(row))));
  const cut = rings.findIndex((_, row) => row === rows || reach(row) >= cutAt);
  a.sheet(rings.slice(0, cut + 1), [0, 0, high * WAIST], { color: blend(color, BAKED, 0.08), foot: blend(BAKED, color, 0.3) }, 75);
  if (cut < rows) a.sheet(rings.slice(cut), [0, 0, high * WAIST], () => ({ color: CRUMB }));
  return (x, y) => {
    const share = Math.sqrt(Math.max(0, 1 - Math.min(1, Math.abs(y) / (long * 0.5)) ** blunt));
    const out = Math.min(1, Math.abs(x) / Math.max(0.001, share * wide * 0.5));
    return high * WAIST + above(high, (1 - out ** (2 / square)) ** (square / 2)) * share;
  };
}

function strewn(a: Carver, count: number, radius: readonly [number, number], top: Top, size: number, colors: readonly number[]): void {
  a.closeUp(() => {
    for (let i = 0; i < count; i += 1) {
      const [turn, out] = [i * 2.39996 + a.random() * 0.4, Math.sqrt((i + 0.5) / count)];
      const [x, y] = [Math.cos(turn) * out * radius[0], Math.sin(turn) * out * radius[1]];
      a.ball(size, [x, y, top(x, y) + size * 0.2], colors[i % colors.length]!, 1, { stretch: [0.6, 1, 0.45], turn: [0, 0, turn * 3] });
    }
  });
}

export function boule(a: Carver, at: Vec, turn: Vec, score: "cross" | "leaf", color: number, size = 1): void {
  a.at(at, turn, () => a.good("loaf", () => {
    const [radius, high] = [0.112 * size, 0.108 * size];
    const top = mound(a, radius, high, color, true);
    if (score === "cross") for (const way of [0.4, 0.4 + Math.PI / 2]) slash(a, top, straight([-Math.cos(way) * radius * 0.7, -Math.sin(way) * radius * 0.7], [Math.cos(way) * radius * 0.7, Math.sin(way) * radius * 0.7], 0, 8), 0.024 * size);
    else {
      slash(a, top, straight([0, -radius * 0.74], [0, radius * 0.74], 0, 8), 0.013 * size);
      a.closeUp(() => {
        for (const side of [-1, 1]) for (const y of [-0.42, -0.08, 0.26]) slash(a, top, straight([side * 0.1 * radius, y * radius], [side * radius * 0.56, (y + 0.3) * radius], side * 0.16, 4), 0.016 * size);
      });
    }
  }));
}

export function batard(a: Carver, at: Vec, turn: Vec, color: number): void {
  a.at(at, turn, () => a.good("loaf", () => {
    const top = log(a, { long: 0.265, wide: 0.135, high: 0.098, color, blunt: 2.3 });
    slash(a, top, straight([-0.012, -0.1], [0.012, 0.1], 0.14, 9), 0.044);
    a.closeUp(() => {
      for (const y of [-0.05, -0.008, 0.034]) slash(a, top, straight([0.032, y - 0.012], [0.052, y + 0.016], 0.1, 3), 0.007);
    });
  }));
}

const TIN = { long: 0.235, wide: 0.128, high: 0.125, blunt: 9, square: 0.56, sides: 20, rows: 14 } as const;

export function tinLoaf(a: Carver, at: Vec, turn: Vec, color: number, isSeeded: boolean): void {
  a.at(at, turn, () => a.good("loaf", () => {
    const top = log(a, { ...TIN, color });
    if (isSeeded) strewn(a, 28, [0.044, 0.1], top, 0.0046, [0xf0dfb4, 0x6a5232, 0xe4c98e]);
    else slash(a, top, straight([0, -0.1], [0, 0.1], 0, 9), 0.036);
  }));
}

export function cutLoaf(a: Carver, at: Vec, turn: Vec, color: number): void {
  a.at(at, turn, () => a.good("loaf", () => {
    const top = log(a, { ...TIN, color, cutAt: 0.03 });
    slash(a, top, straight([0, -0.1], [0, 0.029], 0, 7), 0.036);
  }));
}

export function slice(a: Carver, at: Vec, turn: Vec, color: number): void {
  const [thick, core, section] = [0.013, TIN.high * WAIST, sectionOf(TIN)];
  const rings = [[0, 0.02], [0, 0.95], [0.0015, 1], [thick - 0.0015, 1], [thick, 0.95], [thick, 0.02]] as const;
  a.at(at, turn, () => a.sheet(rings.map(([y, share]) => ringOf(section, y, core, share)), [0, thick / 2, core], (row, column) => ({ color: row % 4 ? browned(color, Math.max(0, Math.sin(roundOf(column + 0.5, TIN.sides)))) : CRUMB }), 40));
}

export function baguette(a: Carver, at: Vec, turn: Vec, color: number): void {
  a.at(at, turn, () => a.good("baguette", () => {
    const top = log(a, { long: 0.52, wide: 0.066, high: 0.054, color, blunt: 4, sides: 12, rows: 14 });
    for (let i = 0; i < 5; i += 1) slash(a, top, straight([-0.013, -0.2 + i * 0.084], [0.013, -0.136 + i * 0.084], 0.06, 5), 0.02);
  }));
}

export function bun(a: Carver, at: Vec, color: number, topping: "seeds" | "sugar"): void {
  a.at(at, [0, 0, a.random() * TAU], () => a.good("bun", () => {
    const top = mound(a, 0.052, 0.05, color, false);
    strewn(a, topping === "seeds" ? 15 : 12, [0.034, 0.034], top, topping === "seeds" ? 0.0026 : 0.0034, topping === "seeds" ? [0x2f2a30, 0x443b40] : [SALT]);
  }));
}

export function pretzel(a: Carver, at: Vec, turn: Vec, size = 1): void {
  const s = size * 0.1;
  const knot: Vec[] = [[0.52, -0.42, 0.3], [0.3, -0.12, 0.34], [0, 0.16, 0.42], [-0.36, 0.44, 0.2], [-0.76, 0.44, 0.17], [-0.96, 0.06, 0.17], [-0.72, -0.4, 0.17], [-0.3, -0.62, 0.2], [0, -0.66, 0.21], [0.3, -0.62, 0.2], [0.72, -0.4, 0.17], [0.96, 0.06, 0.17], [0.76, 0.44, 0.17], [0.36, 0.44, 0.2], [0, 0.16, 0.2], [-0.3, -0.12, 0.3], [-0.52, -0.42, 0.3]];
  a.at(at, turn, () => a.good("pretzel", () => {
    const path = smoothed(knot.map(([x, y, z]): Vec => [x * s, y * s, z * s]), 32);
    const fat = (share: number) => s * mix(0.085, 0.2, Math.sin(share * Math.PI) ** 1.6);
    rolled(a, path, { radius: fat, color: (_, height) => blend(0x6b3316, 0xa8602c, height * 0.9), sides: 8 });
    const belly = path.slice(13, 20);
    a.sheet(belly.map(([x, y, z], i): Vec[] => [-1, 0, 1].map((side) => [x, y + side * s * 0.085 * Math.sin(((i + 0.4) / 6.8) * Math.PI), z + fat(0.5) * (side ? 0.96 : 1.03) + 0.001])), [0, -0.066 * size, -0.3], () => ({ color: CRUMB }), 80);
    for (let i = 0; i < 14; i += 1) {
      const [x, y, z] = path[2 + ((i * 7) % 29)]!;
      a.ball(0.0026, [x + (a.random() - 0.5) * 0.01, y + (a.random() - 0.5) * 0.008, z + fat((2 + ((i * 7) % 29)) / 32) * 0.95], SALT, 1);
    }
  }));
}

export function wreath(a: Carver, at: Vec, turn: Vec, radius: number, color: number): void {
  a.at(at, turn, () => a.good("loaf", () => {
    for (let strand = 0; strand < 3; strand += 1) {
      const path = Array.from({ length: 61 }, (_, i): Vec => {
        const [round, twist] = [(i / 60) * TAU, (i / 60) * TAU * 6 + (strand / 3) * TAU];
        const out = radius + Math.sin(twist) * radius * 0.16;
        return [Math.cos(round) * out, Math.sin(round) * out, radius * (0.2 + Math.sin(twist * 2) * 0.09)];
      });
      rolled(a, path, { radius: () => radius * 0.148, color: (_, height) => browned(color, height * 0.92), sides: 8, flat: 1 });
    }
    for (let i = 0; i < 54; i += 1) {
      const [round, out] = [i * 2.39996, radius * (0.86 + ((i * 7) % 11) * 0.027)];
      a.ball(0.0042, [Math.cos(round) * out, Math.sin(round) * out, radius * 0.41], i % 3 ? 0xf0dfb4 : 0x3a3030, 1, { stretch: [0.6, 1, 0.5], turn: [0, 0, i] });
    }
  }));
}
