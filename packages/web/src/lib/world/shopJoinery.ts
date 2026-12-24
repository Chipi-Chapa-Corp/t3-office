import type { Carver, Finish } from "./carver.ts";
import { blend, type Vec } from "./sculptor.ts";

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

export function plank(a: Carver, [long, deep, high]: Vec, at: Vec, color: number): void {
  a.at(at, [0, 0, 0], () => {
    a.box([long, deep, high], [0, 0, 0], color, 0.007);
    const streaks = 5;
    for (let i = 0; i < streaks; i += 1) {
      const [reach, y] = [long * (0.16 + a.random() * 0.26), ((i + 0.5) / streaks - 0.5) * (deep - 0.03) + (a.random() - 0.5) * 0.008];
      const x = (a.random() - 0.5) * (long - reach - 0.06);
      const thin = 0.0016 + a.random() * 0.0022;
      a.plate([[-reach / 2, 0], [-reach * 0.2, -thin], [reach * 0.25, -thin * 0.8], [reach / 2, 0], [reach * 0.2, thin], [-reach * 0.25, thin * 0.8]], 0.0016, [x, y, high / 2 - 0.0006], blend(color, 0x3a2010, 0.13 + a.random() * 0.12));
    }
  });
}

const [SLATE, CHALK] = [0x2c3231, 0xf6ecd8];

export function priceTag(a: Carver, at: Vec, turn: number, price: string): void {
  a.at(at, [-0.12, 0, turn], () => {
    a.box([0.092, 0.006, 0.058], [0, 0, 0], SLATE, 0.003);
    a.box([0.1, 0.004, 0.066], [0, 0.004, 0], OAK, 0.002);
    a.print(price, 0.034, [0, -0.0045, 0], CHALK, [0, 0, 0], 0.0026);
  });
}
