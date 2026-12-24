import { Carver, type Finish } from "./carver.ts";
import { paper } from "./paper.ts";
import { blend, type Vec } from "./sculptor.ts";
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

interface Panelling {
  readonly width: number;
  readonly count: number;
  readonly front: number;
  readonly from: number;
  readonly to: number;
  readonly color: number;
  readonly finish?: Finish;
}

export function panelling(a: Carver, { width, count, front, from, to, color, finish = {} }: Panelling): void {
  const [middle, tall, step] = [(from + to) / 2, to - from, width / count];
  for (const side of SIDES) {
    a.box([0.06, 0.024, tall], [side * (width / 2 - 0.03), front - 0.006, middle], color, 0.006, finish);
    a.box([width - 0.12, 0.022, 0.07], [0, front - 0.005, middle + side * (tall / 2 - 0.035)], color, 0.006, finish);
  }
  along(count, width, (x, i) => {
    if (i > 0) a.box([0.05, 0.022, tall - 0.14], [x - step / 2, front - 0.005, middle], color, 0.006, finish);
    const [w, h] = [step - 0.052, tall - 0.14];
    for (const side of SIDES) {
      a.box([0.012, 0.014, h], [x + side * (w / 2 - 0.006), front, middle], color, 0.005, finish);
      a.box([w, 0.014, 0.012], [x, front, middle + side * (h / 2 - 0.006)], color, 0.005, finish);
    }
    a.box([w - 0.08, 0.016, h - 0.08], [x, front - 0.001, middle], color, 0.007, finish);
  });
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

export const COUNTER_TOP = 0.99;

export function counter(a: Carver, width: number, top = OAK): void {
  const [half, front] = [width / 2, -0.26];
  a.box([width - 0.08, 0.44, 0.09], [0, 0.02, 0.045], 0x241b16);
  a.box([width, 0.5, 0.82], [0, 0.01, 0.5], WHITE, 0.006, PAINTED);
  panelling(a, { width, count: Math.round(width / 0.46), front, from: 0.09, to: 0.9, color: WHITE, finish: PAINTED });
  a.box([width + 0.04, 0.56, 0.016], [0, 0, 0.918], WALNUT, 0.005);
  for (const [i, y] of [-0.232, -0.078, 0.078, 0.232].entries()) plank(a, [width - 0.06, 0.151, 0.058], [0, y, COUNTER_TOP - 0.029], blend(top, i % 2 ? WHITE : WALNUT, 0.06 + i * 0.03));
  for (const side of SIDES) {
    a.box([0.08, 0.625, 0.058], [side * (half + 0.012), 0, COUNTER_TOP - 0.029], blend(top, WALNUT, 0.24), 0.009);
    for (const y of [-0.23, 0, 0.23]) a.cylinder(0.009, 0.002, [side * (half + 0.012), y, COUNTER_TOP - 0.0005], WALNUT, 0, 10);
  }
}

const KEYS = { digits: 0xe9e2d2, sum: 0xe0b04a, stop: 0xc8473c, go: 0x5f9a5a } as const;

export function register(a: Carver, x: number): void {
  const shell = 0x3a4045;
  a.at([x, 0, COUNTER_TOP], [0, 0, 0], () => {
    for (const sx of SIDES) for (const sy of SIDES) a.cylinder(0.014, 0.008, [sx * 0.15, 0.02 + sy * 0.12, 0], 0x17191b, 0, 10);
    a.box([0.36, 0.3, 0.128], [0, 0.02, 0.071], shell, 0.012);
    a.cylinder(0.008, 0.006, [0.155, -0.128, 0.105], BRASS, 0, 12, { turn: [UP, 0, 0] });
    a.at([-0.045, -0.055, 0.148], [0.2, 0, 0], () => {
      a.box([0.25, 0.14, 0.022], [0, 0, 0], shell, 0.008);
      for (let row = 0; row < 4; row += 1) for (let column = 0; column < 6; column += 1) {
        if (row === 0 && column === 5) continue;
        const isGo = row === 1 && column === 5;
        const color = column < 3 ? KEYS.digits : isGo ? KEYS.go : column === 5 ? KEYS.stop : column === 4 ? KEYS.sum : 0x9fb4b8;
        a.box([0.03, isGo ? 0.054 : 0.022, 0.012], [-0.094 + column * 0.0375, -0.046 + row * 0.0305 - (isGo ? 0.0155 : 0), 0.015], color, 0.004);
      }
    });
    a.box([0.095, 0.11, 0.05], [0.127, -0.015, 0.155], shell, 0.012);
    a.box([0.066, 0.009, 0.004], [0.127, -0.03, 0.18], 0x15171a);
    const slip = [[-0.03, 0.178], [-0.031, 0.215], [-0.04, 0.25], [-0.058, 0.272], [-0.08, 0.27]] as const;
    paper(a, slip.map(([out, up]) => [0.098, 0.156].map((side): Vec => [side, out, up])), () => ({ color: 0xfaf6ea }));
    for (let i = 0; i < 4; i += 1) a.box([i === 3 ? 0.024 : 0.042, 0.002, 0.003], [0.124 - (i === 3 ? 0.009 : 0), -0.0325 - i * 0.0014, 0.196 + i * 0.011], 0x6f6a60);
    a.tube([[-0.03, 0.12, 0.13], [-0.03, 0.125, 0.2], [-0.03, 0.105, 0.25]], 0.016, 0x2a2e32, 10);
    a.at([-0.03, 0.085, 0.262], [-0.3, 0, 0], () => {
      a.box([0.285, 0.022, 0.186], [0, 0.006, 0], 0x25292d, 0.009);
      a.box([0.257, 0.004, 0.152], [0, -0.006, 0.004], 0xcfe6df, 0, LIT);
      a.box([0.257, 0.004, 0.026], [0, -0.0075, 0.067], 0x3f7f77, 0, LIT);
      for (let i = 0; i < 4; i += 1) {
        a.box([0.09 - (i % 2) * 0.022, 0.003, 0.007], [-0.071 - (i % 2) * 0.011, -0.0085, 0.036 - i * 0.02], 0x4d6a68, 0, LIT);
        a.box([0.03, 0.003, 0.007], [0.0, -0.0085, 0.036 - i * 0.02], 0x4d6a68, 0, LIT);
      }
      for (let i = 0; i < 6; i += 1) a.box([0.03, 0.003, 0.03], [0.052 + (i % 2) * 0.037 + 0.012, -0.0085, 0.03 - Math.floor(i / 2) * 0.036], [0xe0b04a, 0x9fc3c6, 0xd98f86][i % 3]!, 0, LIT);
      a.ball(0.003, [0.13, -0.007, -0.084], 0x8ae07a, 1, LIT);
    });
    a.tube([[0.1, 0.165, 0.05], [0.12, 0.215, 0.008], [0.16, 0.27, 0.005], [0.16, 0.308, 0.004], [0.16, 0.322, -0.03], [0.16, 0.324, -0.4]], 0.0048, 0x1b1e20, 6);
  });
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

export function hanging(drop: number, draw: (a: Carver) => void): () => Carver {
  return () => {
    const a = new Carver(400, 0);
    a.lathe([[0.055, 0], [0.057, -0.006], [0.05, -0.016], [0.02, -0.026], [0.012, -0.04]], [0, 0, 0], BRASS, 22, { smooth: 40 });
    a.tube([[0, 0, -0.035], [0, 0, 0.02 - drop]], 0.005, 0x2a2523, 8);
    a.at([0, 0, -drop], [0, 0, 0], () => draw(a));
    return a;
  };
}

type Fill = (a: Carver, z: number, row: number) => void;

export function shelves(seed: number, fill: Fill, rows = 4, back = WALNUT): () => Carver {
  return () => {
    const a = new Carver(seed, 0.4);
    const gap = 1.9 / rows;
    for (let i = 0; i < 7; i += 1) a.box([0.176, 0.026, 2.0], [-0.531 + i * 0.177, 0.17, 1.12], blend(back, i % 2 ? WHITE : 0x1c120c, 0.05), 0.003);
    for (const s of SIDES) {
      a.box([0.05, 0.34, 2.12], [s * 0.625, 0, 1.06], WHITE, 0.005, PAINTED);
      for (const x of SIDES) a.box([0.007, 0.012, 1.86], [s * 0.625 + x * 0.015, -0.171, 1.1], WHITE, 0.003, PAINTED);
    }
    a.box([1.26, 0.3, 0.05], [0, 0.015, 0.025], 0x241b16);
    a.box([1.3, 0.33, 0.085], [0, 0.002, 0.0825], WHITE, 0.006, PAINTED);
    for (const [z, out, high] of [[2.112, 0.36, 0.034], [2.138, 0.384, 0.018], [2.162, 0.41, 0.03], [2.186, 0.43, 0.018]] as const) a.box([1.27 + (out - 0.34), out, high], [0, 0.18 - out / 2, z], WHITE, 0.006, PAINTED);
    for (let row = 0; row < rows; row += 1) {
      const z = 0.14 + row * gap;
      a.box([1.2, 0.31, 0.03], [0, 0.008, z], OAK, 0.002);
      a.box([1.2, 0.014, 0.038], [0, -0.154, z], blend(OAK, WALNUT, 0.22), 0.005);
      for (const s of SIDES) a.box([0.012, 0.29, 0.016], [s * 0.593, 0.01, z - 0.023], WALNUT);
      fill(a, z + 0.018, row);
    }
    return a;
  };
}

const [SLATE, CHALK] = [0x2c3231, 0xf6ecd8];

export function priceTag(a: Carver, at: Vec, turn: number, price: string): void {
  a.at(at, [-0.12, 0, turn], () => {
    a.box([0.092, 0.006, 0.058], [0, 0, 0], SLATE, 0.003);
    a.box([0.1, 0.004, 0.066], [0, 0.004, 0], OAK, 0.002);
    a.write(price, 0.034, [0, -0.005, 0], CHALK, [0, 0, 0], 0.0022);
  });
}
