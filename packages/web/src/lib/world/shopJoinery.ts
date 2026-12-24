import type { Carver, Finish } from "./carver.ts";
import type { Vec } from "./sculptor.ts";
import { STOOL_RING } from "./seatPoses.ts";

export const UP = Math.PI / 2;
export const TAU = Math.PI * 2;
export const SIDES = [-1, 1] as const;
export const WHITE = 0xffffff;
export const CREAM = 0xefe5d2;
export const OAK = 0xb98a5a;
export const WALNUT = 0x6f4a33;
export const IRON = 0x2b3038;
export const STEEL = 0xb4bac0;
export const BRASS = 0xc9a053;
export const CRUST = [0xc98a45, 0xb8763a, 0xd9a35a] as const;
export const SPINES = [0x8c3f38, 0x2f5d58, 0x35507a, 0xc99a45, 0x6d5080, 0xd8ccb4, 0x486b3f, 0xa8623a, 0x2f3340] as const;
export const REDS = [0xd4443f, 0xe8635a, 0xf0a0a0] as const;
export const BLOOMS = [0xd9536a, 0xf0c04c, 0xe88a4a, 0xf4e9dc, 0x9a78c8, 0xe89ab4] as const;
export const TOYS = [0xd4544a, 0x3f86b8, 0xf0c04c, 0x5aa36a, 0xe88a4a, 0x8a68b8] as const;
export const LEAVES = [0x4d8040, 0x6b9a4c, 0x3f6e42] as const;
export const PAINTED = { paint: true } as const;
export const LIT = { glow: true } as const;

export function any<T>(a: Carver, list: readonly T[]): T {
  return list[Math.floor(a.random() * list.length)]!;
}

export function along(count: number, width: number, place: (x: number, i: number) => void): void {
  for (let i = 0; i < count; i += 1) place(((i + 0.5) / count - 0.5) * width, i);
}

export function turned(a: Carver, profile: readonly (readonly [number, number])[], at: Vec, color: number, sides: number, finish: Finish = {}): void {
  a.lathe(profile, at, color, sides, { smooth: 60, isOpen: true, ...finish });
}

export function disc(a: Carver, radius: number, height: number, at: Vec, color: number, sides: number, bevel = 0, finish: Finish = {}): void {
  turned(a, [[radius, 0], [radius, height - bevel], [radius - bevel, height], [0, height]], at, color, sides, finish);
}

export function counter(a: Carver, w: number, top = OAK): void {
  a.box([w, 0.52, 0.94], [0, 0, 0.47], WHITE, 0.01, PAINTED);
  a.box([w + 0.1, 0.64, 0.055], [0, 0, 0.965], top, 0.015);
  a.box([w + 0.02, 0.54, 0.1], [0, 0, 0.05], IRON);
  along(Math.round(w / 0.45), w, (x) => a.box([0.34, 0.03, 0.6], [x, -0.265, 0.5], WHITE, 0.012, PAINTED));
}

export function register(a: Carver, x: number): void {
  a.box([0.36, 0.3, 0.14], [x, 0.02, 1.06], IRON, 0.02);
  a.box([0.3, 0.04, 0.2], [x, 0.1, 1.24], IRON, 0.015, { turn: [-0.3, 0, 0] });
  a.box([0.25, 0.01, 0.15], [x, 0.075, 1.24], 0xbfe0d8, 0, { turn: [-0.3, 0, 0], glow: true });
}

export function stool(a: Carver, x: number, y: number, color: number): void {
  a.cylinder(0.17, 0.07, [x, y, 0.62], color, 0.02, 12);
  a.cylinder(0.025, 0.6, [x, y, 0.02], STEEL, 0, 6);
  a.cylinder(0.15, 0.03, [x, y, 0], STEEL, 0, 10);
  a.ring(0.19, 0.012, [x, y, STOOL_RING - 0.012], STEEL, 14, 5);
  for (const turn of [0, Math.PI / 2]) a.box([0.38, 0.018, 0.014], [x, y, STOOL_RING - 0.012], STEEL, 0, { turn: [0, 0, turn] });
}

export function plinths(a: Carver, heights: readonly number[], color: number): void {
  along(heights.length, 1.44, (x, i) => {
    a.box([1.44 / heights.length - 0.03, 0.56, heights[i]!], [x, 0, heights[i]! / 2], WHITE, 0.012, PAINTED);
    a.box([1.44 / heights.length, 0.6, 0.035], [x, 0, heights[i]!], color, 0.01);
  });
}
