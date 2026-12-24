import type { Carver, Finish } from "./carver.ts";
import type { Vec } from "./sculptor.ts";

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
