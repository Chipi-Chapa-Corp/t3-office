import { Carver } from "./carver.ts";
import { blend, type Vec } from "./sculptor.ts";

const UP = Math.PI / 2;
const TAU = Math.PI * 2;
const SIDES = [-1, 1] as const;
const WHITE = 0xffffff;
const CREAM = 0xefe5d2;
const OAK = 0xb98a5a;
const WALNUT = 0x6f4a33;
const IRON = 0x2b3038;
const STEEL = 0xb4bac0;
const BRASS = 0xc9a053;
const CRUST = [0xc98a45, 0xb8763a, 0xd9a35a] as const;
const SPINES = [0x8c3f38, 0x2f5d58, 0x35507a, 0xc99a45, 0x6d5080, 0xd8ccb4, 0x486b3f, 0xa8623a, 0x2f3340] as const;
const REDS = [0xd4443f, 0xe8635a, 0xf0a0a0] as const;
const BLOOMS = [0xd9536a, 0xf0c04c, 0xe88a4a, 0xf4e9dc, 0x9a78c8, 0xe89ab4] as const;
const TOYS = [0xd4544a, 0x3f86b8, 0xf0c04c, 0x5aa36a, 0xe88a4a, 0x8a68b8] as const;
const LEAVES = [0x4d8040, 0x6b9a4c, 0x3f6e42] as const;
const PAINTED = { paint: true } as const;
const LIT = { glow: true } as const;

type Fill = (a: Carver, z: number, row: number) => void;

function any<T>(a: Carver, list: readonly T[]): T {
  return list[Math.floor(a.random() * list.length)]!;
}

function along(count: number, width: number, place: (x: number, i: number) => void): void {
  for (let i = 0; i < count; i += 1) place(((i + 0.5) / count - 0.5) * width, i);
}

function shelves(seed: number, fill: Fill, rows = 4, back = WALNUT): () => Carver {
  return () => {
    const a = new Carver(seed, 0.4);
    const gap = 1.9 / rows;
    a.box([1.3, 0.03, 2.12], [0, 0.17, 1.06], back);
    for (const s of SIDES) a.box([0.05, 0.34, 2.12], [s * 0.625, 0, 1.06], WHITE, 0, PAINTED);
    a.box([1.36, 0.4, 0.09], [0, -0.01, 2.16], WHITE, 0.015, PAINTED);
    a.box([1.3, 0.32, 0.12], [0, 0, 0.06], WHITE, 0, PAINTED);
    for (let row = 0; row < rows; row += 1) {
      const z = 0.14 + row * gap;
      a.box([1.22, 0.33, 0.035], [0, 0, z], OAK);
      fill(a, z + 0.018, row);
    }
    return a;
  };
}

function loaf(a: Carver, x: number, y: number, z: number, isLong = false): void {
  const color = any(a, CRUST);
  a.ball(0.1, [x, y, z + 0.07], color, 1, { stretch: isLong ? [0.6, 2.2, 0.62] : [1.15, 1, 0.8], foot: blend(color, 0x6b3d1c, 0.5) });
}

function books(a: Carver, x0: number, x1: number, y: number, z: number, height: number): void {
  let x = x0;
  while (x < x1 - 0.06) {
    const t = 0.04 + a.random() * 0.045;
    const h = height * (0.7 + a.random() * 0.3);
    if (a.random() < 0.08) a.box([0.16, 0.18, 0.05], [x + 0.08, y, z + 0.025], any(a, SPINES));
    else a.box([t - 0.005, 0.22, h], [x + t / 2, y, z + h / 2], any(a, SPINES));
    x += a.random() < 0.08 ? 0.17 : t;
  }
}

function jar(a: Carver, x: number, y: number, z: number, h: number, color: number, lid = BRASS): void {
  a.cylinder(0.065, h, [x, y, z], color, 0.012, 8);
  a.cylinder(0.055, 0.03, [x, y, z + h], lid, 0, 8);
}

function bottle(a: Carver, x: number, y: number, z: number, h: number, color: number): void {
  a.lathe([[0.042, 0], [0.042, h * 0.6], [0.016, h * 0.78], [0.016, h]], [x, y, z], color, 7, { smooth: 40 });
}

function sprig(a: Carver, x: number, y: number, z: number, size: number, bloom: readonly number[]): void {
  a.ball(size, [x, y, z + size * 0.6], any(a, LEAVES), 1, { rough: 0.25, sway: 0.15 });
  for (let i = 0; i < 7; i += 1) {
    const [turn, up] = [i * 2.4, 0.35 + a.random() * 0.6];
    const flat = Math.sqrt(1 - up * up) * size * 1.1;
    a.ball(size * 0.36, [x + Math.cos(turn) * flat, y + Math.sin(turn) * flat, z + size * (0.6 + up * 1.05)], any(a, bloom), 1, { sway: 0.2 });
  }
}

function cup(a: Carver, x: number, y: number, z: number, color = CREAM): void {
  a.cylinder(0.07, 0.01, [x, y, z], color, 0, 8);
  a.lathe([[0.025, 0], [0.045, 0.06]], [x, y, z + 0.01], color, 8);
}

function counter(a: Carver, w: number, top = OAK): void {
  a.box([w, 0.52, 0.94], [0, 0, 0.47], WHITE, 0.01, PAINTED);
  a.box([w + 0.1, 0.64, 0.055], [0, 0, 0.965], top, 0.015);
  a.box([w + 0.02, 0.54, 0.1], [0, 0, 0.05], IRON);
  along(Math.round(w / 0.45), w, (x) => a.box([0.34, 0.03, 0.6], [x, -0.265, 0.5], WHITE, 0.012, PAINTED));
}

function table(a: Carver, radius: number, h: number, top: number, leg = IRON): void {
  a.cylinder(radius, 0.04, [0, 0, h - 0.04], top, 0.012, 16);
  a.cylinder(0.035, h - 0.06, [0, 0, 0.02], leg, 0, 7);
  a.lathe([[radius * 0.62, 0], [radius * 0.55, 0.03], [0.05, 0.06]], [0, 0, 0], leg, 12);
}

function chair(a: Carver, x: number, y: number, turn: number, color: number): void {
  a.at([x, y, 0], [0, 0, turn], () => {
    a.box([0.38, 0.38, 0.045], [0, 0, 0.45], color, 0.015);
    for (const [lx, ly] of [[-0.16, -0.16], [0.16, -0.16], [-0.16, 0.16], [0.16, 0.16]] as const) a.box([0.035, 0.035, 0.44], [lx, ly, 0.22], WALNUT);
    for (const lx of [-0.16, 0, 0.16]) a.box([0.03, 0.03, 0.4], [lx, 0.17, 0.66], WALNUT);
    a.box([0.38, 0.04, 0.09], [0, 0.17, 0.87], color, 0.015);
  });
}

function stool(a: Carver, x: number, y: number, color: number): void {
  a.cylinder(0.17, 0.07, [x, y, 0.62], color, 0.02, 12);
  a.cylinder(0.025, 0.6, [x, y, 0.02], STEEL, 0, 6);
  a.cylinder(0.15, 0.03, [x, y, 0], STEEL, 0, 10);
}

function chalk(a: Carver, w: number, h: number, z: number): void {
  a.box([w, 0.04, h], [0, 0.1, z], OAK, 0.01);
  a.box([w - 0.1, 0.02, h - 0.1], [0, 0.075, z], 0x272d2c);
  a.box([w * 0.5, 0.01, 0.06], [0, 0.06, z + h / 2 - 0.16], 0xf0c04c);
  for (let row = 0; row < Math.floor((h - 0.36) / 0.13); row += 1) {
    const y = z + h / 2 - 0.32 - row * 0.13;
    a.box([w * (0.28 + a.random() * 0.2), 0.01, 0.028], [-w * 0.2, 0.06, y], CREAM);
    a.box([0.09, 0.01, 0.028], [w * 0.34, 0.06, y], 0xe88a4a);
  }
}

function hanging(drop: number, draw: (a: Carver) => void): () => Carver {
  return () => {
    const a = new Carver(400, 0);
    a.cylinder(0.05, 0.03, [0, 0, -0.03], IRON, 0, 8);
    a.box([0.012, 0.012, drop], [0, 0, -drop / 2], IRON);
    a.at([0, 0, -drop], [0, 0, 0], () => draw(a));
    return a;
  };
}

function showcase(seed: number, w: number, fill: Fill): () => Carver {
  return () => {
    const a = new Carver(seed, 0.35);
    a.box([w, 0.6, 0.42], [0, 0, 0.21], WHITE, 0.015, PAINTED);
    a.box([w, 0.03, 0.86], [0, 0.29, 0.85], CREAM);
    for (const s of SIDES) a.box([0.035, 0.56, 0.86], [s * (w / 2 - 0.018), 0.01, 0.85], STEEL);
    a.box([w + 0.04, 0.5, 0.05], [0, 0.06, 1.3], OAK, 0.012);
    a.box([w - 0.1, 0.04, 0.025], [0, -0.12, 1.265], 0xfff0cf, 0, LIT);
    for (const [row, z] of [0.44, 0.72, 0.99].entries()) {
      a.box([w - 0.06, 0.52 - row * 0.09, 0.02], [0, 0.02 + row * 0.045, z], 0xdfe5e4);
      fill(a, z + 0.01, row);
    }
    return a;
  };
}

function plinths(a: Carver, heights: readonly number[], color: number): void {
  along(heights.length, 1.44, (x, i) => {
    a.box([1.44 / heights.length - 0.03, 0.56, heights[i]!], [x, 0, heights[i]! / 2], WHITE, 0.012, PAINTED);
    a.box([1.44 / heights.length, 0.6, 0.035], [x, 0, heights[i]!], color, 0.01);
  });
}

function cake(a: Carver, x: number, y: number, z: number, color: number, tiers: number): void {
  a.cylinder(0.05, 0.12, [x, y, z], CREAM, 0, 8);
  a.cylinder(0.19, 0.015, [x, y, z + 0.12], CREAM, 0, 14);
  for (let i = 0; i < tiers; i += 1) {
    const [r, level] = [0.16 - i * 0.045, z + 0.135 + i * 0.1];
    a.cylinder(r, 0.1, [x, y, level], i % 2 ? CREAM : color, 0.02, 14);
    for (let k = 0; k < 8; k += 1) a.ball(0.018, [x + Math.cos((k / 8) * TAU) * (r - 0.02), y + Math.sin((k / 8) * TAU) * (r - 0.02), level + 0.105], i % 2 ? color : CREAM, 1);
  }
  a.ball(0.025, [x, y, z + 0.15 + tiers * 0.1], 0xc83c3c, 1);
}

function record(a: Carver, x: number, y: number, z: number, r: number, label: number, turn: Vec): void {
  a.at([x, y, z], turn, () => {
    a.cylinder(r, 0.012, [0, 0, 0], 0x17181c, 0, 18);
    a.cylinder(r * 0.36, 0.016, [0, 0, 0], label, 0, 12);
  });
}

function sleeve(a: Carver, x: number, y: number, z: number, size: number, lean: number): void {
  const [ground, ink, spot] = [any(a, SPINES), any(a, BLOOMS), any(a, SPINES)];
  a.at([x, y, z], [lean, 0, 0], () => {
    a.box([size, 0.014, size], [0, 0, 0], ground);
    const kind = a.random();
    if (kind < 0.34) a.cylinder(size * 0.3, 0.02, [0, 0, 0], ink, 0, 12, { turn: [UP, 0, 0] });
    else if (kind < 0.67) for (const k of [-1, 0, 1]) a.box([size * 0.18, 0.02, size * (0.72 - Math.abs(k) * 0.2)], [k * size * 0.26, -0.004, 0], k ? ink : spot);
    else {
      a.box([size * 0.86, 0.02, size * 0.34], [0, -0.004, -size * 0.2], ink);
      a.cylinder(size * 0.16, 0.024, [size * 0.12, 0, size * 0.18], spot, 0, 10, { turn: [UP, 0, 0] });
    }
  });
}

function guitar(a: Carver, x: number, y: number, z: number, color: number, lean = 0, isElectric = false): void {
  a.at([x, y, z], [lean, 0, 0], () => {
    const deep = isElectric ? 0.05 : 0.1;
    a.cylinder(0.185, deep, [0, deep / 2, 0.18], color, 0.015, 14, { turn: [UP, 0, 0] });
    a.cylinder(0.145, deep, [0, deep / 2, 0.42], color, 0.015, 14, { turn: [UP, 0, 0] });
    a.box([0.2, deep * 0.98, 0.16], [0, 0, 0.31], color);
    if (isElectric) for (const h of [0.2, 0.32]) a.box([0.15, 0.02, 0.04], [0, -deep / 2, h], CREAM);
    else a.cylinder(0.055, 0.01, [0, -deep / 2 + 0.002, 0.36], 0x201713, 0, 12, { turn: [UP, 0, 0] });
    a.box([0.09, 0.025, 0.03], [0, -deep / 2 - 0.006, 0.13], WALNUT);
    a.box([0.05, 0.03, 0.56], [0, -deep / 2 + 0.01, 0.74], WALNUT);
    a.box([0.08, 0.025, 0.14], [0, -deep / 2 + 0.01, 1.07], isElectric ? color : WALNUT, 0.01);
    for (const s of SIDES) for (const k of [0, 1, 2]) a.box([0.03, 0.02, 0.015], [s * 0.05, -deep / 2 + 0.01, 1.03 + k * 0.04], BRASS);
  });
}

function bear(a: Carver, x: number, y: number, z: number, size: number, color: number): void {
  const pale = blend(color, WHITE, 0.45);
  a.at([x, y, z], [0, 0, 0], () => {
    a.ball(size * 0.5, [0, 0, size * 0.48], color, 2, { stretch: [1, 0.86, 1] });
    a.ball(size * 0.32, [0, -size * 0.2, size * 0.46], pale, 1, { stretch: [1, 0.8, 1] });
    a.ball(size * 0.36, [0, -size * 0.04, size * 1.14], color, 2);
    a.ball(size * 0.15, [0, -size * 0.34, size * 1.06], pale, 1);
    a.ball(size * 0.055, [0, -size * 0.48, size * 1.1], IRON, 1);
    for (const s of SIDES) {
      a.ball(size * 0.14, [s * size * 0.27, 0, size * 1.42], color, 1);
      a.ball(size * 0.045, [s * size * 0.14, -size * 0.34, size * 1.22], IRON, 1);
      a.ball(size * 0.17, [s * size * 0.48, -size * 0.18, size * 0.66], color, 1, { stretch: [0.8, 1.2, 1.4] });
      a.ball(size * 0.2, [s * size * 0.3, -size * 0.46, size * 0.16], color, 1, { stretch: [0.9, 1.5, 0.9] });
    }
  });
}

function bicycle(a: Carver, color: number): void {
  const wheels = [[-0.52, 0.34], [0.52, 0.34]] as const;
  for (const [x, z] of wheels) {
    a.ring(0.32, 0.022, [x, 0, z], IRON, 20, 5, [UP, 0, 0]);
    a.ring(0.285, 0.01, [x, 0, z], STEEL, 16, 4, [UP, 0, 0]);
    for (let k = 0; k < 8; k += 1) a.box([0.006, 0.006, 0.56], [x, 0, z], STEEL, 0, { turn: [0, (k * Math.PI) / 8, 0] });
  }
  const [seat, crank, head]: Vec[] = [[-0.2, 0, 0.8], [-0.06, 0, 0.32], [0.36, 0, 0.78]];
  const [rear, fore]: Vec[] = [[-0.52, 0, 0.34], [0.52, 0, 0.34]];
  for (const [from, to] of [[seat!, crank!], [seat!, head!], [crank!, head!], [crank!, rear!], [seat!, rear!], [head!, fore!]] as const) a.tube([from, to], 0.02, color, 6);
  a.box([0.24, 0.1, 0.05], [-0.22, 0, 0.88], WALNUT, 0.02);
  a.tube([[0.36, 0, 0.78], [0.33, 0, 0.94]], 0.014, STEEL, 5);
  a.tube([[0.2, -0.24, 0.94], [0.34, -0.2, 0.96], [0.36, 0, 0.94], [0.34, 0.2, 0.96], [0.2, 0.24, 0.94]], 0.014, STEEL, 5);
  a.cylinder(0.075, 0.02, [-0.06, 0.01, 0.32], STEEL, 0, 12, { turn: [UP, 0, 0] });
  a.box([0.24, 0.2, 0.17], [0.52, 0, 0.82], OAK, 0.02);
}

function arcade(a: Carver, x: number, color: number, screen: number): void {
  a.at([x, 0, 0], [0, 0, 0], () => {
    a.box([0.56, 0.4, 0.9], [0, 0, 0.45], color, 0.015);
    a.box([0.56, 0.34, 0.84], [0, 0.03, 1.3], color, 0.015);
    a.box([0.56, 0.22, 0.08], [0, -0.2, 0.93], IRON, 0.01, { turn: [0.25, 0, 0] });
    a.box([0.44, 0.02, 0.4], [0, -0.15, 1.28], 0x10131c);
    a.box([0.38, 0.02, 0.33], [0, -0.158, 1.28], screen, 0, LIT);
    for (let i = 0; i < 5; i += 1) a.box([0.045, 0.012, 0.045], [-0.13 + i * 0.065, -0.172, 1.18 + (i % 3) * 0.08], any(a, TOYS), 0, LIT);
    a.box([0.5, 0.05, 0.15], [0, -0.16, 1.63], blend(screen, WHITE, 0.4), 0.01, LIT);
    a.tube([[-0.13, -0.22, 0.96], [-0.13, -0.24, 1.05]], 0.008, STEEL, 5);
    a.ball(0.026, [-0.13, -0.24, 1.06], 0xd4544a, 1);
    for (const k of [0, 1, 2]) a.cylinder(0.02, 0.02, [0.04 + k * 0.06, -0.23, 0.965], any(a, TOYS), 0, 7);
  });
}

const windowBox = (bloom: readonly number[], seed: number) => () => {
  const a = new Carver(seed, 0.3);
  a.box([1.05, 0.2, 0.19], [0, -0.02, 0.095], WALNUT, 0.015);
  along(6, 0.96, (x) => sprig(a, x, -0.04 + (a.random() - 0.5) * 0.05, 0.16, 0.11, bloom));
  for (let i = 0; i < 9; i += 1) a.leaf(0.24, 0.07, [-0.48 + i * 0.12, -0.1, 0.2], [-0.9, 0, (a.random() - 0.5) * 0.8 + Math.PI], LEAVES[1], LEAVES[2], 0.2);
  return a;
};

const distantWindowBox = (bloom: readonly number[], seed: number) => () => {
  const a = new Carver(seed, 0.3);
  a.box([1.05, 0.2, 0.19], [0, -0.02, 0.095], WALNUT);
  along(4, 0.8, (x) => a.ball(0.13, [x, -0.05, 0.21], LEAVES[1], 1, { stretch: [1.1, 0.8, 0.7], sway: 0.15 }));
  along(6, 0.9, (x) => a.ball(0.075, [x, -0.06 + (a.random() - 0.5) * 0.08, 0.33], any(a, bloom), 1));
  return a;
};

export const SHOP_PROPS: Readonly<Record<string, () => Carver>> = {
  shelf_bread: shelves(301, (a, z, row) => along(row === 3 ? 7 : 5, 1.16, (x) => loaf(a, x, 0, z, row === 3))),
  shelf_books: shelves(302, (a, z) => books(a, -0.58, 0.58, 0.02, z, 0.32), 5),
  shelf_bottles: shelves(303, (a, z, row) => along(9, 1.14, (x) => (row % 2 ? bottle(a, x, 0, z, 0.26 + a.random() * 0.1, any(a, [0x3f6b4a, 0x8c5a2c, 0x9fc0c4, 0x7a2f32])) : jar(a, x, 0, z, 0.16 + a.random() * 0.08, any(a, [0xdfe8e4, 0xb8d4cc, 0xe0c890, 0xd49a8a]), CREAM))), 5, CREAM),
  shelf_jars: shelves(304, (a, z, row) => along(7, 1.14, (x) => jar(a, x, 0, z, 0.2 + ((row + 1) % 2) * 0.08, any(a, [0xb5552f, 0xd9a13c, 0x7a8f3c, 0xa8323a, 0x8a5a34, 0xe0cfa4]))), 4),
  shelf_tins: shelves(305, (a, z) => along(6, 1.12, (x, i) => {
    const color = any(a, [0x4d6b46, 0x8c3f38, 0xc99a45, 0x35507a, 0x2f3340]);
    if (i % 3 === 2) a.lathe([[0.05, 0], [0.085, 0.05], [0.075, 0.13], [0.03, 0.16], [0, 0.18]], [x, 0, z], CREAM, 9, { smooth: 60 });
    else a.box([0.13, 0.13, 0.22], [x, 0, z + 0.11], color, 0.015);
    if (i % 3 !== 2) a.box([0.135, 0.135, 0.07], [x, 0, z + 0.1], CREAM);
  }), 5),
  shelf_toys: shelves(306, (a, z, row) => along(4, 1.1, (x, i) => {
    const color = any(a, TOYS);
    if ((row + i) % 4 === 0) bear(a, x, 0, z, 0.17, any(a, [0xa8764a, 0xd9b48a, 0x7a5a44]));
    else if ((row + i) % 4 === 1) a.ball(0.11, [x, 0, z + 0.11], color, 2);
    else if ((row + i) % 4 === 2) for (const [k, level] of [0, 0.1, 0.2].entries()) a.box([0.1, 0.1, 0.095], [x + (k % 2) * 0.02, 0, z + 0.05 + level], TOYS[(i + k * 2 + row) % 6]!, 0.01);
    else {
      a.box([0.17, 0.12, 0.15], [x, 0, z + 0.14], color, 0.01);
      a.box([0.11, 0.1, 0.1], [x, 0, z + 0.28], STEEL, 0.01);
      for (const s of SIDES) a.ball(0.018, [x + s * 0.028, -0.055, z + 0.29], 0xf0c04c, 1, LIT);
      for (const s of SIDES) a.box([0.05, 0.08, 0.07], [x + s * 0.05, 0, z + 0.035], IRON);
    }
  }), 4, 0xe6dfcc),
  shelf_curios: shelves(307, (a, z, row) => along(4, 1.1, (x, i) => {
    const kind = (row * 3 + i) % 5;
    if (kind === 0) a.lathe([[0.04, 0], [0.095, 0.1], [0.05, 0.22], [0.07, 0.3]], [x, 0, z], any(a, [0x3f6b8c, 0xc9d4d2, 0x8c3f38]), 10, { smooth: 60 });
    else if (kind === 1) books(a, x - 0.12, x + 0.12, 0, z, 0.26);
    else if (kind === 2) {
      a.box([0.2, 0.12, 0.2], [x, 0, z + 0.1], WALNUT, 0.02);
      a.cylinder(0.075, 0.01, [x, -0.06, z + 0.11], CREAM, 0, 12, { turn: [UP, 0, 0] });
    } else if (kind === 3) {
      for (const s of SIDES) a.cylinder(0.02, 0.2, [x + s * 0.06, 0, z], BRASS, 0, 6);
      for (const s of SIDES) a.cylinder(0.014, 0.1, [x + s * 0.06, 0, z + 0.2], CREAM, 0, 6);
    } else a.box([0.2, 0.03, 0.27], [x, 0.05, z + 0.135], BRASS, 0.01);
  }), 4),
  menu_board: () => {
    const a = new Carver(310, 0);
    chalk(a, 1.16, 1.1, 1.72);
    a.box([1.2, 0.3, 0.9], [0, 0.02, 0.45], WHITE, 0.01, PAINTED);
    a.box([1.26, 0.36, 0.045], [0, 0.01, 0.92], OAK, 0.01);
    along(4, 1, (x) => jar(a, x, 0, 0.94, 0.14, any(a, SPINES)));
    return a;
  },
  poster_wall: () => {
    const a = new Carver(311, 0);
    for (const s of SIDES) {
      a.box([0.58, 0.05, 0.94], [s * 0.32, 0.12, 1.5], BRASS, 0.012);
      a.at([s * 0.32, 0.085, 1.5], [0, 0, 0], () => {
        const [sky, sun, hill] = s < 0 ? [0x2f4468, 0xf0c04c, 0x7a3a4a] : [0xc8593c, 0xf3e4c4, 0x2f3340];
        a.box([0.5, 0.02, 0.86], [0, 0, 0], sky);
        a.cylinder(0.15, 0.03, [0, 0, 0.1], sun, 0, 16, { turn: [UP, 0, 0] });
        a.box([0.5, 0.03, 0.24], [0, -0.004, -0.31], hill);
        for (const [x, h] of [[-0.16, 0.22], [0.02, 0.36], [0.17, 0.18]] as const) a.box([0.1, 0.035, h], [x, -0.006, -0.3 + h / 2], blend(hill, 0, 0.4));
        a.box([0.4, 0.04, 0.05], [0, -0.006, 0.34], sun);
      });
      a.ball(0.035, [s * 0.32, -0.02, 2.06], 0xffdca0, 1, LIT);
    }
    a.box([1.3, 0.05, 0.75], [0, 0.15, 0.375], WALNUT);
    return a;
  },
  popcorn: () => {
    const a = new Carver(312, 0.3);
    a.box([0.8, 0.4, 0.8], [0, 0, 0.4], 0xb83c38, 0.02);
    for (const s of SIDES) a.box([0.04, 0.42, 0.8], [s * 0.2, 0, 0.42], CREAM);
    for (const x of SIDES) for (const y of SIDES) a.box([0.04, 0.04, 0.8], [x * 0.36, y * 0.17, 1.2], BRASS);
    a.box([0.74, 0.36, 0.02], [0, 0, 0.83], CREAM);
    for (let i = 0; i < 46; i += 1) {
      const [x, y] = [(a.random() - 0.5) * 0.64, (a.random() - 0.5) * 0.28];
      a.ball(0.045, [x, y, 0.86 + a.random() * 0.3 * (1 - Math.abs(x) * 1.8)], any(a, [0xf6e6b8, 0xf0d488]), 1);
    }
    a.lathe([[0.1, 0], [0.13, 0.08], [0.13, 0.14]], [0, 0, 1.36], STEEL, 12);
    a.box([0.86, 0.46, 0.12], [0, 0, 1.66], 0xb83c38, 0.03);
    a.box([0.6, 0.04, 0.03], [0, -0.1, 1.58], 0xfff0c8, 0, LIT);
    return a;
  },
  rope: () => {
    const a = new Carver(313, 0);
    for (const x of [-0.6, 0, 0.6]) {
      a.cylinder(0.12, 0.03, [x, 0, 0], BRASS, 0, 12);
      a.cylinder(0.02, 0.86, [x, 0, 0.03], BRASS, 0, 7);
      a.ball(0.04, [x, 0, 0.92], BRASS, 1);
    }
    for (const x of [-0.6, 0]) a.tube([[x, 0, 0.82], [x + 0.15, 0, 0.66], [x + 0.3, 0, 0.6], [x + 0.45, 0, 0.66], [x + 0.6, 0, 0.82]], 0.025, 0x9c2f38, 6);
    return a;
  },
  till_counter: () => {
    const a = new Carver(314, 0.35);
    counter(a, 1.7);
    a.box([0.36, 0.3, 0.14], [0.45, 0.02, 1.06], IRON, 0.02);
    a.box([0.3, 0.04, 0.2], [0.45, 0.1, 1.24], IRON, 0.015, { turn: [-0.3, 0, 0] });
    a.box([0.25, 0.01, 0.15], [0.45, 0.075, 1.24], 0xbfe0d8, 0, { turn: [-0.3, 0, 0], glow: true });
    a.box([0.26, 0.2, 0.05], [-0.5, 0, 1.015], CREAM, 0.01);
    a.lathe([[0.05, 0], [0.07, 0.09], [0.04, 0.16]], [-0.15, 0.1, 0.99], 0x6f8c94, 10, { smooth: 60 });
    sprig(a, -0.15, 0.1, 1.13, 0.09, BLOOMS);
    a.lathe([[0.05, 0], [0.045, 0.03], [0.01, 0.05]], [0.12, -0.12, 0.99], BRASS, 10);
    return a;
  },
  espresso_counter: () => {
    const a = new Carver(315, 0.35);
    counter(a, 1.9);
    a.box([0.72, 0.36, 0.34], [-0.4, 0.06, 1.2], STEEL, 0.03);
    a.box([0.76, 0.4, 0.06], [-0.4, 0.06, 1.41], 0x9c3f38, 0.015);
    for (const x of [-0.58, -0.4, -0.22]) {
      a.cylinder(0.035, 0.08, [x, -0.15, 1.17], IRON, 0, 8);
      a.box([0.025, 0.14, 0.02], [x, -0.24, 1.2], WALNUT);
    }
    along(7, 0.66, (x) => cup(a, x - 0.4, 0.05, 1.44));
    a.lathe([[0.09, 0], [0.09, 0.2], [0.05, 0.24], [0.11, 0.42]], [0.18, 0.08, 0.99], IRON, 10);
    a.cylinder(0.16, 0.02, [0.62, 0, 1.1], CREAM, 0, 14);
    a.cylinder(0.03, 0.11, [0.62, 0, 0.99], CREAM, 0, 8);
    for (let i = 0; i < 6; i += 1) a.ball(0.055, [0.62 + Math.cos(i) * 0.09, Math.sin(i) * 0.09, 1.15], any(a, CRUST), 1, { stretch: [1.3, 0.8, 0.7] });
    return a;
  },
  kitchen_line: () => {
    const a = new Carver(316, 0.35);
    a.box([1.9, 0.6, 0.86], [0, 0, 0.43], STEEL, 0.015);
    for (const [x, color] of [[-0.6, STEEL], [0, 0x8c4a34], [0.6, STEEL]] as const) {
      a.cylinder(0.2, 0.26, [x, 0, 0.86], color, 0.015, 14);
      a.cylinder(0.17, 0.02, [x, 0, 1.1], 0xd9a35a, 0, 14);
      for (let i = 0; i < 4; i += 1) a.ball(0.07, [x + (a.random() - 0.5) * 0.14, (a.random() - 0.5) * 0.14, 1.24 + i * 0.13], 0xf4efe4, 1);
    }
    a.box([1.9, 0.5, 0.3], [0, 0.05, 2.1], STEEL, 0.02, { taper: 0.8 });
    return a;
  },
  turntable_counter: () => {
    const a = new Carver(317, 0.35);
    counter(a, 1.8);
    for (const x of [-0.42, 0.42]) {
      a.box([0.5, 0.4, 0.09], [x, 0, 1.035], x < 0 ? WALNUT : IRON, 0.015);
      record(a, x - 0.05, 0, 1.085, 0.16, any(a, BLOOMS), [0, 0, 0]);
      a.tube([[x + 0.18, 0.12, 1.12], [x + 0.14, -0.06, 1.12], [x + 0.06, -0.1, 1.11]], 0.008, STEEL, 4);
    }
    a.ring(0.09, 0.015, [0, 0.05, 1.05], IRON, 12, 5, [UP, 0, 0], Math.PI);
    return a;
  },
  case_pastry: showcase(320, 1.7, (a, z, row) => along(7 - row, 1.5, (x, i) => {
    if (row === 1 && i % 2) cake(a, x, 0, z - 0.1, any(a, [0xe89ab4, 0x7a4a34, 0xf0d488]), 1);
    else if (row === 2) a.ring(0.055, 0.032, [x, 0, z + 0.03], any(a, [0xe89ab4, 0x7a4a34, 0xf0c04c, 0xd9a35a]), 9, 5);
    else a.ball(0.075, [x, 0, z + 0.05], any(a, CRUST), 1, { stretch: [1.35, 0.85, 0.75] });
  })),
  case_cheese: showcase(321, 1.7, (a, z, row) => along(5, 1.5, (x, i) => {
    if ((i + row) % 3 === 0) a.cylinder(0.13, 0.1, [x, 0, z], any(a, [0xe8c25a, 0xf0dca0, 0xc8593c]), 0.02, 14);
    else if ((i + row) % 3 === 1) a.lathe([[0.15, 0], [0.15, 0.12]], [x, 0, z], 0xf0c860, 3, { smooth: 10 });
    else a.cylinder(0.05, 0.32, [x - 0.02, 0.15, z + 0.05], 0x9c4238, 0.02, 9, { turn: [UP, 0, 0] });
  })),
  gelato_case: () => {
    const a = new Carver(322, 0.3);
    a.box([1.5, 0.66, 0.72], [0, 0, 0.36], WHITE, 0.03, PAINTED);
    a.box([1.52, 0.68, 0.06], [0, 0, 0.6], CREAM);
    a.box([1.5, 0.66, 0.05], [0, 0, 0.74], STEEL, 0.01);
    for (let i = 0; i < 5; i += 1) {
      for (const y of [-0.15, 0.15]) {
        const color = any(a, [0xf4b8c4, 0x9ed4b4, 0xf6e6b8, 0x7a4a34, 0xf0a04c, 0xb898d8, 0xe85a6a, 0xa8c85a]);
        const x = -0.58 + i * 0.29;
        a.box([0.26, 0.27, 0.05], [x, y, 0.76], color, 0.01);
        a.ball(0.11, [x, y, 0.8], color, 1, { stretch: [1, 1.05, 0.75], rough: 0.12 });
      }
    }
    for (const s of SIDES) a.box([0.03, 0.04, 0.5], [s * 0.72, 0.3, 1], STEEL);
    a.box([1.5, 0.3, 0.03], [0, 0.18, 1.26], STEEL);
    for (let i = 0; i < 3; i += 1) {
      a.lathe([[0.005, 0], [0.05, 0.15]], [-0.45 + i * 0.2, 0.18, 1.28], CRUST[0], 8);
      a.ball(0.06, [-0.45 + i * 0.2, 0.18, 1.46], BLOOMS[(i * 2) % 6]!, 1);
    }
    return a;
  },
  pizza_counter: () => {
    const a = new Carver(323, 0.3);
    counter(a, 1.9, 0xd9d3c6);
    for (const x of [-0.6, 0, 0.6]) {
      a.cylinder(0.24, 0.02, [x, 0, 0.995], OAK, 0, 16);
      a.cylinder(0.21, 0.025, [x, 0, 1.012], CRUST[0], 0.01, 16);
      a.cylinder(0.18, 0.01, [x, 0, 1.035], 0xd9542f, 0, 16);
      for (let i = 0; i < 7; i += 1) a.cylinder(0.032, 0.012, [x + Math.cos(i * 2.4) * 0.05 * Math.sqrt(i + 0.5), Math.sin(i * 2.4) * 0.05 * Math.sqrt(i + 0.5), 1.042], i % 3 ? 0xf4ead0 : 0x4d8040, 0, 7);
    }
    return a;
  },
  window_bread: () => {
    const a = new Carver(330, 0.35);
    plinths(a, [0.62, 0.84, 0.62], OAK);
    for (const x of [-0.48, 0.48]) {
      a.lathe([[0.16, 0], [0.21, 0.13]], [x, 0, 0.64], 0xa8773f, 12);
      for (let i = 0; i < 7; i += 1) a.tube([[x + Math.cos(i * 2.4) * 0.09, Math.sin(i * 2.4) * 0.09, 0.7], [x + Math.cos(i * 2.4) * 0.17, Math.sin(i * 2.4) * 0.12, 1.24]], 0.037, any(a, CRUST), 6);
    }
    for (const [x, y, z] of [[-0.12, -0.1, 0.86], [0.12, -0.1, 0.86], [0, 0.12, 0.86], [0, 0, 1]] as const) loaf(a, x, y, z);
    a.ring(0.12, 0.045, [0.02, 0.24, 1.32], CRUST[1], 12, 6, [UP, 0, 0]);
    return a;
  },
  window_cakes: () => {
    const a = new Carver(331, 0.35);
    plinths(a, [0.6, 0.6, 0.6], CREAM);
    cake(a, -0.48, 0, 0.62, 0xe89ab4, 3);
    cake(a, 0, -0.04, 0.62, 0x9ed4b4, 2);
    cake(a, 0.48, 0, 0.62, 0x7a4a34, 3);
    return a;
  },
  window_books: () => {
    const a = new Carver(332, 0.35);
    plinths(a, [0.58, 0.76, 0.58], WALNUT);
    along(5, 1.36, (x, i) => {
      const z = Math.abs(x) < 0.24 ? 0.78 : 0.6;
      a.at([x, -0.12, z + 0.15], [-0.22, 0, 0], () => {
        const color = SPINES[(i * 2 + 1) % 9]!;
        a.box([0.2, 0.035, 0.28], [0, 0, 0], color);
        a.box([0.13, 0.04, 0.03], [0, -0.002, 0.07], CREAM);
        a.box([0.1, 0.04, 0.09], [0, -0.002, -0.05], blend(color, WHITE, 0.4));
      });
    });
    for (const [x, base] of [[-0.5, 0.6], [0, 0.78], [0.5, 0.6]] as const) for (let k = 0; k < 7; k += 1) a.box([0.24 - a.random() * 0.03, 0.18, 0.045], [x + (a.random() - 0.5) * 0.03, 0.15, base + 0.022 + k * 0.045], any(a, SPINES), 0, { turn: [0, 0, (a.random() - 0.5) * 0.3] });
    return a;
  },
  window_records: () => {
    const a = new Carver(333, 0.35);
    plinths(a, [0.56, 0.72, 0.56], OAK);
    for (const [x, z] of [[-0.48, 0.75], [0.48, 0.75], [0, 0.91]] as const) sleeve(a, x, 0.08, z, 0.33, -0.18);
    for (const [x, z] of [[-0.3, 0.76], [0.66, 0.76]] as const) record(a, x, 0.14, z, 0.15, any(a, BLOOMS), [UP - 0.18, 0, 0]);
    a.lathe([[0.03, 0], [0.05, 0.12], [0.24, 0.36], [0.27, 0.38]], [0, 0.12, 1.12], BRASS, 14, { turn: [0.9, 0, 0], smooth: 60 });
    return a;
  },
  window_plants: () => {
    const a = new Carver(334, 0.4);
    along(4, 1.36, (x, i) => {
      const h = 0.3 + (i % 2) * 0.24;
      a.box([0.32, 0.4, h], [x, 0, h / 2], OAK, 0.012);
      a.lathe([[0.1, 0], [0.14, 0.2], [0.15, 0.2]], [x, 0, h], [0xb8623f, 0xd9d3c6, 0x54707a, 0xc99a45][i]!, 12);
      if (i % 2) for (let k = 0; k < 9; k += 1) a.leaf(0.5, 0.13, [x, 0, h + 0.18], [0.95 - (k % 3) * 0.28, 0, k * 2.4], LEAVES[1], LEAVES[2], 0.15);
      else sprig(a, x, 0, h + 0.16, 0.19, BLOOMS);
    });
    return a;
  },
  window_toys: () => {
    const a = new Carver(335, 0.35);
    plinths(a, [0.56, 0.72, 0.56], 0xf0c04c);
    bear(a, 0, 0, 0.74, 0.34, 0xa8764a);
    for (const [k, [x, z]] of ([[-0.6, 0.58], [-0.42, 0.58], [-0.51, 0.74]] as const).entries()) a.box([0.16, 0.16, 0.155], [x, 0, z + 0.08], TOYS[k]!, 0.015);
    a.lathe([[0.1, 0], [0.11, 0.24], [0.07, 0.42], [0, 0.56]], [0.5, 0, 0.66], 0xe8e2d4, 12, { smooth: 50 });
    a.lathe([[0.071, 0.41], [0, 0.565]], [0.5, 0, 0.66], 0xd4544a, 12, { smooth: 50 });
    for (let k = 0; k < 3; k += 1) a.box([0.02, 0.14, 0.2], [0.5 + Math.cos((k / 3) * TAU) * 0.12, Math.sin((k / 3) * TAU) * 0.12, 0.7], 0xd4544a, 0, { turn: [0, 0, (k / 3) * TAU + UP] });
    a.cylinder(0.04, 0.02, [0.5, -0.1, 0.96], 0x3f86b8, 0, 10, { turn: [UP, 0, 0] });
    return a;
  },
  window_train: () => {
    const a = new Carver(336, 0.35);
    plinths(a, [0.6], 0x7aa35a);
    a.ring(0.42, 0.012, [0, 0, 0.635], IRON, 26, 4);
    for (const [i, turn] of [0, 0.62, 1.2].entries()) {
      a.at([Math.cos(-turn - 0.6) * 0.42, Math.sin(-turn - 0.6) * 0.42, 0.65], [0, 0, -turn - 0.6 + UP], () => {
        a.box([0.24, 0.13, 0.05], [0, 0, 0.05], IRON);
        if (i) a.box([0.21, 0.13, 0.12], [0, 0, 0.13], TOYS[i]!, 0.015);
        else {
          a.cylinder(0.06, 0.15, [-0.05, 0, 0.14], TOYS[0], 0.01, 10, { turn: [0, UP, 0] });
          a.box([0.09, 0.13, 0.2], [-0.08, 0, 0.17], TOYS[0], 0.012);
          a.cylinder(0.022, 0.1, [0.06, 0, 0.18], BRASS, 0, 7);
        }
        for (const x of [-0.07, 0.07]) for (const y of SIDES) a.cylinder(0.035, 0.02, [x, y * 0.075, 0.035], BRASS, 0, 9, { turn: [UP, 0, 0] });
      });
    }
    for (const [x, y] of [[-0.1, 0.05], [0.12, -0.08]] as const) {
      a.cylinder(0.02, 0.1, [x, y, 0.62], WALNUT, 0, 6);
      a.lathe([[0.12, 0], [0, 0.3]], [x, y, 0.7], LEAVES[0], 9);
    }
    for (const x of SIDES) bear(a, x * 0.6, 0.1, 0.62, 0.22, x < 0 ? 0xd9b48a : 0x7a5a44);
    return a;
  },
  window_cheese: () => {
    const a = new Carver(337, 0.35);
    plinths(a, [0.58, 0.72, 0.58], 0xd9d3c6);
    for (const [x, z, n] of [[-0.48, 0.6, 3], [0, 0.74, 2], [0.48, 0.6, 4]] as const) for (let k = 0; k < n; k += 1) a.cylinder(0.2 - k * 0.022, 0.1, [x, 0, z + k * 0.102], [0xe8c25a, 0xc8593c, 0xf0dca0][(k + n) % 3]!, 0.02, 16);
    a.box([1.4, 0.03, 0.03], [0, 0, 1.94], IRON);
    along(7, 1.3, (x, i) => {
      a.box([0.008, 0.008, 0.16], [x, 0, 1.86], CREAM);
      if (i % 2) a.tube([[x, 0, 1.8], [x + 0.02, 0, 1.6], [x, 0, 1.42]], 0.035, 0x9c4238, 7);
      else a.lathe([[0.02, 0.42], [0.06, 0.34], [0.12, 0.14], [0.08, 0.02], [0, 0]], [x, 0, 1.38], 0xa8583f, 10, { smooth: 60 });
    });
    return a;
  },
  window_globes: () => {
    const a = new Carver(338, 0.3);
    plinths(a, [0.62, 0.78, 0.62], CREAM);
    for (const [x, z, color] of [[-0.48, 0.64, 0x3fa38c], [0, 0.8, 0xd4544a], [0.48, 0.64, 0x3f86b8]] as const) {
      a.lathe([[0.07, 0], [0.03, 0.05], [0.13, 0.18], [0.15, 0.28], [0.1, 0.4], [0.03, 0.46], [0.045, 0.52], [0, 0.62]], [x, 0, z], color, 12, { smooth: 60, glow: true });
    }
    along(6, 1.3, (x) => jar(a, x, -0.2, Math.abs(x) < 0.24 ? 0.8 : 0.64, 0.11, any(a, [0xdfe8e4, 0xb8d4cc, 0xf0dca0]), CREAM));
    return a;
  },
  window_guitars: () => {
    const a = new Carver(339, 0.35);
    plinths(a, [0.34], WALNUT);
    guitar(a, -0.46, 0.05, 0.38, 0xc98a45, -0.14);
    guitar(a, 0, 0.05, 0.38, 0xb83c38, -0.14, true);
    guitar(a, 0.46, 0.05, 0.38, 0x7a4a34, -0.14);
    return a;
  },
  window_bike: () => {
    const a = new Carver(340, 0.3);
    a.box([1.4, 0.5, 0.2], [0, 0, 0.1], OAK, 0.015);
    a.at([0, 0, 0.2], [0, 0, 0.12], () => bicycle(a, 0x3f7f8c));
    return a;
  },
  window_curios: () => {
    const a = new Carver(341, 0.35);
    plinths(a, [0.58, 0.74, 0.58], WALNUT);
    a.lathe([[0.08, 0], [0.16, 0.16], [0.08, 0.34], [0.11, 0.44]], [-0.48, 0, 0.6], 0x3f6b8c, 14, { smooth: 60 });
    a.box([0.3, 0.2, 0.18], [0.02, 0, 0.85], WALNUT, 0.015);
    a.lathe([[0.02, 0], [0.04, 0.1], [0.19, 0.3], [0.23, 0.32]], [0.02, 0.02, 0.95], BRASS, 14, { turn: [0.8, 0, 0], smooth: 60 });
    a.cylinder(0.08, 0.02, [0.48, 0, 0.6], BRASS, 0, 12);
    a.cylinder(0.018, 0.34, [0.48, 0, 0.62], BRASS, 0, 7);
    a.lathe([[0.17, 0], [0.08, 0.18]], [0.48, 0, 0.94], 0x5aa36a, 14, LIT);
    return a;
  },
  table_books: () => {
    const a = new Carver(342, 0.35);
    a.box([1, 0.66, 0.06], [0, 0, 0.72], WHITE, 0.015, PAINTED);
    for (const x of SIDES) for (const y of SIDES) a.box([0.06, 0.06, 0.7], [x * 0.43, y * 0.26, 0.35], WHITE, 0, PAINTED);
    for (const x of [-0.34, 0, 0.34]) for (const y of [-0.15, 0.15]) for (let k = 0; k < 2 + Math.floor(a.random() * 5); k += 1) a.box([0.24, 0.2, 0.04], [x, y, 0.77 + k * 0.04], any(a, SPINES), 0, { turn: [0, 0, (a.random() - 0.5) * 0.35] });
    return a;
  },
  armchair: () => {
    const a = new Carver(343, 0.4);
    const cloth = 0x8c4a3f;
    a.box([0.78, 0.7, 0.26], [0, 0, 0.25], cloth, 0.05);
    a.box([0.56, 0.52, 0.14], [0, -0.06, 0.44], blend(cloth, WHITE, 0.15), 0.05);
    a.box([0.78, 0.18, 0.72], [0, 0.3, 0.62], cloth, 0.07);
    for (const s of SIDES) a.box([0.15, 0.66, 0.34], [s * 0.37, -0.03, 0.46], cloth, 0.06);
    for (const x of SIDES) for (const y of SIDES) a.cylinder(0.025, 0.13, [x * 0.32, y * 0.28, 0], WALNUT, 0, 6);
    a.cylinder(0.13, 0.02, [0.62, 0.1, 0], BRASS, 0, 12);
    a.cylinder(0.014, 1.35, [0.62, 0.1, 0.02], BRASS, 0, 6);
    a.lathe([[0.2, 0], [0.12, 0.22]], [0.62, 0.1, 1.32], 0xffdfa8, 14, LIT);
    return a;
  },
  menu_strips: () => {
    const a = new Carver(344, 0);
    a.box([1.3, 0.05, 0.9], [0, 0.15, 0.45], WALNUT);
    along(7, 1.2, (x, i) => {
      a.box([0.13, 0.02, 0.62], [x, 0.13, 1.7], i % 3 === 1 ? 0xb83c30 : 0xf0e4c8);
      for (let k = 0; k < 4; k += 1) a.box([0.06, 0.01, 0.05], [x, 0.115, 1.9 - k * 0.12], i % 3 === 1 ? 0xf0e4c8 : IRON);
    });
    return a;
  },
  ramen_bar: () => {
    const a = new Carver(345, 0.35);
    a.box([1.5, 0.4, 0.9], [0, 0.16, 0.45], WHITE, 0.01, PAINTED);
    a.box([1.54, 0.54, 0.06], [0, 0.1, 0.93], OAK, 0.012);
    for (const x of [-0.48, 0, 0.48]) {
      stool(a, x, -0.34, 0xb83c30);
      a.lathe([[0.05, 0], [0.13, 0.09]], [x, 0.02, 0.96], x ? 0x2f3340 : 0xb83c30, 12);
      a.cylinder(0.115, 0.01, [x, 0.02, 1.035], 0xd9a35a, 0, 12);
      a.ball(0.035, [x - 0.04, 0, 1.05], 0xf4efe4, 1);
      a.cylinder(0.035, 0.015, [x + 0.04, 0.03, 1.045], 0xe89ab4, 0, 8);
      for (const k of [-0.01, 0.015]) a.box([0.008, 0.26, 0.008], [x + 0.08 + k, 0, 1.06], WALNUT, 0, { turn: [0.12, 0, 0.3] });
    }
    return a;
  },
  cafe_table: () => {
    const a = new Carver(346, 0.35);
    table(a, 0.33, 0.74, 0xd9d3c6);
    chair(a, -0.52, 0, UP, 0xb98a5a);
    chair(a, 0.52, 0, -UP, 0xb98a5a);
    cup(a, -0.14, 0.02, 0.74);
    cup(a, 0.13, -0.06, 0.74, 0x6f8c94);
    a.lathe([[0.03, 0], [0.045, 0.08], [0.025, 0.13]], [0.02, 0.14, 0.74], 0x6f8c94, 9, { smooth: 60 });
    sprig(a, 0.02, 0.14, 0.84, 0.06, BLOOMS);
    return a;
  },
  pizza_table: () => {
    const a = new Carver(347, 0.35);
    table(a, 0.36, 0.74, OAK);
    for (let x = -3; x <= 3; x += 1) for (let y = -3; y <= 3; y += 1) if (Math.hypot(x, y) < 3.4) a.box([0.098, 0.098, 0.008], [x * 0.1, y * 0.1, 0.746], (x + y) % 2 ? 0xf4ead8 : 0xb83c30);
    a.cylinder(0.16, 0.02, [0, 0, 0.75], CRUST[0], 0, 14);
    a.cylinder(0.135, 0.01, [0, 0, 0.77], 0xe88a3a, 0, 14);
    bottle(a, 0.2, 0.16, 0.75, 0.26, 0x3f6b4a);
    chair(a, -0.54, 0, UP, WALNUT);
    chair(a, 0.54, 0, -UP, WALNUT);
    return a;
  },
  tea_table: () => {
    const a = new Carver(348, 0.35);
    a.box([1.3, 0.62, 0.05], [0, 0, 0.62], WALNUT, 0.015);
    for (const x of SIDES) for (const y of SIDES) a.box([0.06, 0.06, 0.6], [x * 0.56, y * 0.24, 0.3], WALNUT);
    a.box([0.9, 0.34, 0.012], [0, 0, 0.65], 0xa3a878);
    a.lathe([[0.06, 0], [0.12, 0.07], [0.11, 0.14], [0.04, 0.18], [0.015, 0.2], [0.02, 0.23]], [0, 0.02, 0.655], 0x54707a, 12, { smooth: 60 });
    a.tube([[0.1, 0.02, 0.72], [0.17, 0.02, 0.77], [0.19, 0.02, 0.82]], 0.014, 0x54707a, 6);
    a.ring(0.09, 0.012, [0, 0.02, 0.83], WALNUT, 10, 5, [UP, 0, 0], Math.PI);
    for (const x of [-0.34, -0.22, 0.32]) a.lathe([[0.025, 0], [0.045, 0.07]], [x, -0.06, 0.655], CREAM, 9);
    a.lathe([[0.03, 0], [0.05, 0.1], [0.02, 0.22]], [0.5, 0.12, 0.65], CREAM, 9, { smooth: 60 });
    a.tube([[0.5, 0.12, 0.86], [0.46, 0.1, 1.05], [0.52, 0.08, 1.22]], 0.008, WALNUT, 4);
    for (let i = 0; i < 6; i += 1) a.ball(0.025, [0.47 + a.random() * 0.06, 0.07 + a.random() * 0.06, 0.95 + i * 0.05], 0xf0a8b8, 1, { sway: 0.1 });
    for (const x of [-0.35, 0.35]) a.cylinder(0.2, 0.045, [x, -0.5, 0], 0x8c3f38, 0.018, 14);
    return a;
  },
  sleeve_wall: () => {
    const a = new Carver(349, 0);
    a.box([1.3, 0.04, 2.05], [0, 0.16, 1.1], WALNUT);
    for (let row = 0; row < 5; row += 1) {
      a.box([1.26, 0.09, 0.025], [0, 0.1, 0.24 + row * 0.39], OAK);
      along(3, 1.22, (x, i) => (row === 2 && i === 1 ? record(a, x, 0.1, 0.44 + row * 0.39, 0.16, any(a, BLOOMS), [UP, 0, 0]) : sleeve(a, x, 0.1, 0.43 + row * 0.39, 0.33, -0.08)));
    }
    return a;
  },
  record_bin: () => {
    const a = new Carver(350, 0.3);
    a.box([1.1, 0.7, 0.1], [0, 0, 0.55], WHITE, 0.012, PAINTED);
    for (const s of SIDES) a.box([0.04, 0.7, 0.36], [s * 0.53, 0, 0.72], WHITE, 0, PAINTED);
    for (const s of SIDES) a.box([1.1, 0.04, 0.3], [0, s * 0.33, 0.7], WHITE, 0, PAINTED);
    for (const x of SIDES) for (const y of SIDES) a.box([0.05, 0.05, 0.52], [x * 0.48, y * 0.28, 0.26], WALNUT);
    for (const x of [-0.34, 0, 0.34]) for (let k = 0; k < 9; k += 1) a.box([0.31, 0.014, 0.31], [x, -0.25 + k * 0.06, 0.77], any(a, [...SPINES, ...BLOOMS]), 0, { turn: [-0.24, 0, 0] });
    return a;
  },
  flower_steps: () => {
    const a = new Carver(351, 0.4);
    for (const [row, h] of [0.24, 0.62, 1].entries()) {
      const y = -0.16 + row * 0.16;
      a.box([1.3, 0.2, h], [0, y, h / 2], WHITE, 0.012, PAINTED);
      along(4, 1.24, (x) => {
        const color = any(a, BLOOMS);
        a.lathe([[0.08, 0], [0.115, 0.22]], [x, y, h], any(a, [STEEL, 0xb8623f, 0x54707a]), 10);
        sprig(a, x, y, h + 0.2, 0.15, [color, blend(color, WHITE, 0.35)]);
      });
    }
    return a;
  },
  pizza_oven: () => {
    const a = new Carver(352, 0.4);
    a.box([1.26, 0.36, 0.8], [0, 0, 0.4], 0x9c4a34, 0.015);
    a.ball(0.62, [0, 0.12, 0.92], 0xe6dccb, 3, { stretch: [1, 0.55, 1] });
    a.box([0.62, 0.08, 0.42], [0, -0.2, 1.03], 0x9c4a34, 0.02);
    a.box([0.48, 0.09, 0.32], [0, -0.205, 1], 0x1a1310, 0.02);
    for (let i = 0; i < 7; i += 1) a.lathe([[0.05, 0], [0.03, 0.09], [0, 0.17 + a.random() * 0.08]], [-0.18 + i * 0.06, -0.26, 0.86], any(a, [0xffa23c, 0xffd060, 0xff7a2c]), 6, LIT);
    a.cylinder(0.12, 1, [0, 0.1, 1.5], 0x9c4a34, 0, 10);
    a.box([1.3, 0.5, 0.05], [0, -0.04, 0.82], 0xd9d3c6, 0.01);
    for (let i = 0; i < 9; i += 1) a.cylinder(0.05, 0.3, [-0.44 + (i % 5) * 0.22, 0.14, 0.12 + Math.floor(i / 5) * 0.12], WALNUT, 0, 7, { turn: [UP, 0, 0] });
    return a;
  },
  key_wall: () => {
    const a = new Carver(353, 0.2);
    a.box([1.3, 0.1, 1.3], [0, 0.12, 1.55], WALNUT, 0.015);
    for (let row = 0; row < 5; row += 1) {
      along(6, 1.2, (x) => {
        a.box([0.17, 0.02, 0.2], [x, 0.065, 1.08 + row * 0.24], 0x3a271c);
        a.box([0.02, 0.02, 0.07], [x, 0.045, 1.12 + row * 0.24], BRASS);
        a.cylinder(0.022, 0.015, [x, 0.045, 1.07 + row * 0.24], any(a, [0x9c3f38, BRASS]), 0, 8, { turn: [UP, 0, 0] });
      });
    }
    a.box([1.3, 0.34, 0.9], [0, 0, 0.45], WALNUT, 0.015);
    a.cylinder(0.17, 0.03, [0, 0.04, 2.4], BRASS, 0, 18, { turn: [UP, 0, 0] });
    a.cylinder(0.145, 0.034, [0, 0.036, 2.4], CREAM, 0, 18, { turn: [UP, 0, 0] });
    a.box([0.012, 0.012, 0.11], [0, -0.005, 2.44], IRON);
    a.box([0.08, 0.012, 0.012], [0.03, -0.005, 2.4], IRON);
    return a;
  },
  sofa_set: () => {
    const a = new Carver(354, 0.4);
    const cloth = 0x8c3f45;
    a.box([1.36, 0.6, 0.24], [0, 0.04, 0.26], cloth, 0.05);
    a.box([1.36, 0.16, 0.6], [0, 0.3, 0.6], cloth, 0.07);
    for (const s of SIDES) {
      a.cylinder(0.1, 0.6, [s * 0.66, 0.34, 0.52], cloth, 0.03, 10, { turn: [UP, 0, 0] });
      a.box([0.6, 0.48, 0.12], [s * 0.3, -0.02, 0.42], blend(cloth, WHITE, 0.12), 0.05);
      a.box([0.26, 0.1, 0.26], [s * 0.42, 0.14, 0.6], BRASS, 0.045, { turn: [-0.25, 0, 0.1 * s] });
    }
    a.box([0.42, 0.24, 0.32], [0.1, -0.42, 0.16], 0x8a5a34, 0.025);
    a.box([0.36, 0.2, 0.22], [0.08, -0.42, 0.43], 0x54707a, 0.025);
    for (const z of [0.16, 0.43]) a.box([0.03, 0.26, z === 0.16 ? 0.32 : 0.22], [0, -0.42, z], BRASS);
    return a;
  },
  palm_pot: () => {
    const a = new Carver(355, 0.4);
    a.lathe([[0.15, 0], [0.22, 0.36], [0.24, 0.36], [0.24, 0.42], [0.2, 0.42]], [0, 0, 0], 0x54707a, 12, { smooth: 40 });
    a.cylinder(0.2, 0.02, [0, 0, 0.38], 0x3a271c, 0, 12);
    a.tube([[0, 0, 0.38], [0.03, 0, 0.8], [0, 0.02, 1.15]], 0.045, 0x8a6a44, 6);
    for (let k = 0; k < 13; k += 1) a.leaf(0.72, 0.17, [0, 0.02, 1.12], [0.95 - (k % 4) * 0.27, 0, k * 2.4], LEAVES[1], LEAVES[0], 0.15);
    return a;
  },
  ham_rail: () => {
    const a = new Carver(356, 0.25);
    a.box([1.3, 0.05, 2.1], [0, 0.16, 1.05], 0xe8e2d4);
    for (const z of [1.1, 2.1]) a.tube([[-0.62, 0, z], [0.62, 0, z]], 0.018, STEEL, 6);
    along(5, 1.16, (x, i) => {
      if (i % 2) for (const k of [-0.05, 0.05]) a.tube([[x + k, 0, 2.08], [x + k, 0, 1.75], [x + k * 1.5, 0, 1.5]], 0.036, 0x8c3a30, 7);
      else a.lathe([[0.02, 0.6], [0.05, 0.5], [0.14, 0.2], [0.09, 0.03], [0, 0]], [x, 0, 1.48], 0xb0644a, 10, { smooth: 60 });
    });
    along(6, 1.16, (x) => {
      a.box([0.008, 0.008, 0.1], [x, 0, 1.05], CREAM);
      a.ball(0.075, [x, 0, 0.93], any(a, [0xf0dca0, 0xe8c25a, 0xd9954a]), 1, { stretch: [1, 1, 1.35] });
    });
    a.box([1.3, 0.34, 0.7], [0, 0, 0.35], WHITE, 0.012, PAINTED);
    return a;
  },
  mirror_station: () => {
    const a = new Carver(357, 0.2);
    a.box([1.1, 0.05, 1.16], [0, 0.14, 1.52], WALNUT, 0.02);
    a.box([0.98, 0.03, 1.04], [0, 0.11, 1.52], 0xb9cdd4);
    a.box([0.16, 0.034, 1.02], [-0.2, 0.108, 1.52], 0xdce8ea);
    for (let i = 0; i < 6; i += 1) for (const s of SIDES) a.ball(0.035, [s * 0.52, 0.08, 1.06 + i * 0.185], 0xfff0cc, 1, LIT);
    a.box([1.24, 0.34, 0.05], [0, 0, 0.86], CREAM, 0.012);
    a.box([1.1, 0.28, 0.3], [0, 0.03, 0.68], WHITE, 0.015, PAINTED);
    along(6, 1, (x) => bottle(a, x, 0.04, 0.885, 0.15 + a.random() * 0.1, any(a, [0x3f86b8, 0x5aa36a, 0xe88a4a, 0xf4efe4])));
    return a;
  },
  barber_chair: () => {
    const a = new Carver(358, 0.4);
    const leather = 0x8c3434;
    a.cylinder(0.28, 0.05, [0, 0, 0], STEEL, 0.012, 16);
    a.cylinder(0.07, 0.4, [0, 0, 0.05], STEEL, 0, 10);
    a.box([0.56, 0.54, 0.14], [0, 0, 0.52], leather, 0.045);
    a.box([0.52, 0.12, 0.66], [0, 0.28, 0.9], leather, 0.05, { turn: [-0.16, 0, 0] });
    a.box([0.28, 0.1, 0.16], [0, 0.36, 1.32], leather, 0.04, { turn: [-0.16, 0, 0] });
    for (const s of SIDES) {
      a.box([0.08, 0.44, 0.05], [s * 0.32, -0.02, 0.76], leather, 0.02);
      a.box([0.03, 0.05, 0.22], [s * 0.32, -0.14, 0.64], STEEL);
    }
    a.box([0.4, 0.22, 0.04], [0, -0.44, 0.2], STEEL, 0.012, { turn: [0.3, 0, 0] });
    return a;
  },
  teddy: () => {
    const a = new Carver(359, 0.4);
    bear(a, 0, 0, 0.02, 0.62, 0xb98a5a);
    a.box([0.3, 0.05, 0.1], [0, -0.24, 0.56], 0xd4544a, 0.02);
    return a;
  },
  rocking_horse: () => {
    const a = new Carver(360, 0.3);
    for (const y of SIDES) a.tube([[-0.48, y * 0.16, 0.16], [-0.24, y * 0.16, 0.05], [0, y * 0.16, 0.02], [0.24, y * 0.16, 0.05], [0.48, y * 0.16, 0.16]], 0.025, 0xd4544a, 6);
    for (const x of SIDES) for (const y of SIDES) a.tube([[x * 0.28, y * 0.16, 0.06], [x * 0.2, y * 0.09, 0.45]], 0.034, 0xe8d8b8, 6);
    a.ball(0.2, [0, 0, 0.52], 0xe8d8b8, 2, { stretch: [1.6, 0.8, 0.85] });
    a.tube([[0.22, 0, 0.58], [0.34, 0, 0.8], [0.36, 0, 0.9]], 0.085, 0xe8d8b8, 8);
    a.ball(0.1, [0.44, 0, 0.92], 0xe8d8b8, 1, { stretch: [1.6, 0.8, 0.85] });
    for (let i = 0; i < 5; i += 1) a.ball(0.055, [0.19 + i * 0.03, 0, 0.7 + i * 0.075], 0x8a4a34, 1);
    a.tube([[-0.3, 0, 0.58], [-0.42, 0, 0.5], [-0.44, 0, 0.34]], 0.04, 0x8a4a34, 6);
    a.box([0.24, 0.28, 0.05], [0, 0, 0.69], 0x3f86b8, 0.02);
    return a;
  },
  apothecary: () => {
    const a = new Carver(361, 0.3);
    a.box([1.3, 0.34, 1.1], [0, 0, 0.55], WHITE, 0.012, PAINTED);
    for (let row = 0; row < 5; row += 1) along(5, 1.24, (x) => {
      a.box([0.225, 0.02, 0.18], [x, -0.172, 0.16 + row * 0.2], CREAM, 0.008);
      a.ball(0.016, [x, -0.19, 0.16 + row * 0.2], BRASS, 1);
    });
    a.box([1.34, 0.38, 0.045], [0, 0, 1.12], OAK, 0.012);
    along(6, 1.2, (x, i) => (i % 2 ? jar(a, x, 0, 1.14, 0.22, any(a, [0xf4efe4, 0x54707a])) : bottle(a, x, 0, 1.14, 0.3, any(a, [0x3f6b4a, 0x3f6b8c, 0x8c5a2c]))));
    a.box([0.34, 0.04, 0.1], [0, 0.13, 1.9], 0x3fa36a, 0, LIT);
    a.box([0.1, 0.042, 0.34], [0, 0.13, 1.9], 0x3fa36a, 0, LIT);
    return a;
  },
  guitar_wall: () => {
    const a = new Carver(362, 0);
    a.box([1.3, 0.04, 2.1], [0, 0.16, 1.05], OAK);
    for (let i = 0; i < 9; i += 1) a.box([1.3, 0.045, 0.012], [0, 0.158, 0.2 + i * 0.22], WALNUT);
    along(3, 1.24, (x, i) => guitar(a, x, 0.08, 1.02 - (i % 2) * 0.16, [0xc98a45, 0x2f5d7a, 0xb83c38][i]!, 0, i > 0));
    along(2, 1, (x, i) => {
      a.box([0.46, 0.3, 0.5], [x, 0, 0.25], i ? 0x3a3330 : 0x54433a, 0.02);
      a.box([0.38, 0.02, 0.32], [x, -0.155, 0.22], 0xa8957a);
    });
    return a;
  },
  drum_kit: () => {
    const a = new Carver(363, 0.3);
    const shell = 0xb83c38;
    a.cylinder(0.28, 0.32, [0, 0.16, 0.29], shell, 0.012, 18, { turn: [UP, 0, 0] });
    a.cylinder(0.25, 0.01, [0, -0.162, 0.29], CREAM, 0, 18, { turn: [UP, 0, 0] });
    for (const [x, y, z, r, h] of [[-0.2, 0.05, 0.6, 0.15, 0.16], [0.18, 0.05, 0.6, 0.16, 0.18], [0.46, 0.18, 0.28, 0.2, 0.26], [-0.46, 0.14, 0.5, 0.17, 0.1]] as const) {
      a.cylinder(r, h, [x, y, z], shell, 0.008, 14);
      a.cylinder(r - 0.012, 0.012, [x, y, z + h], CREAM, 0, 14);
    }
    for (const [x, z] of [[-0.42, 1.12], [0.46, 1.2]] as const) {
      a.cylinder(0.012, z, [x, 0.22, 0], STEEL, 0, 5);
      a.lathe([[0.22, 0], [0.04, 0.03], [0, 0.04]], [x, 0.22, z], BRASS, 16, { turn: [0.16, 0, 0] });
    }
    return a;
  },
  wheel_wall: () => {
    const a = new Carver(364, 0);
    a.box([1.3, 0.04, 2.1], [0, 0.16, 1.05], 0xc9b48c);
    for (const [x, z] of [[-0.32, 1.72], [0.32, 1.72]] as const) {
      a.ring(0.27, 0.022, [x, 0.08, z], IRON, 18, 5, [UP, 0, 0]);
      for (let k = 0; k < 6; k += 1) a.box([0.007, 0.007, 0.5], [x, 0.08, z], STEEL, 0, { turn: [0, (k * Math.PI) / 6, 0] });
    }
    along(7, 1.1, (x, i) => {
      a.box([0.026, 0.02, 0.2 + (i % 3) * 0.05], [x, 0.12, 1.18], i % 2 ? STEEL : 0xb83c38);
      a.box([0.06, 0.022, 0.045], [x, 0.12, 1.3], STEEL);
    });
    a.box([1.3, 0.38, 0.06], [0, 0, 0.86], OAK, 0.012);
    for (const s of SIDES) a.box([0.07, 0.34, 0.84], [s * 0.58, 0, 0.42], WALNUT);
    for (const [k, z] of [0.12, 0.4].entries()) a.box([0.9, 0.3, 0.24], [0, 0.02, z + 0.06], k ? 0x3f7f8c : 0xb83c38, 0.015);
    a.lathe([[0.05, 0], [0.05, 0.14], [0.015, 0.2]], [0.36, 0, 0.89], 0x3f86b8, 9);
    return a;
  },
  arcade_row: () => {
    const a = new Carver(365, 0.25);
    arcade(a, -0.34, 0x6a4fb0, 0x54d8d0);
    arcade(a, 0.34, 0xc2486a, 0xf0c04c);
    return a;
  },
  claw_machine: () => {
    const a = new Carver(366, 0.25);
    a.box([0.8, 0.7, 0.7], [0, 0, 0.35], 0x2f9a9a, 0.03);
    a.box([0.8, 0.7, 0.22], [0, 0, 1.72], 0x2f9a9a, 0.03);
    a.box([0.6, 0.03, 0.12], [0, -0.355, 1.72], 0xffe08a, 0.01, LIT);
    for (const x of SIDES) for (const y of SIDES) a.box([0.04, 0.04, 0.95], [x * 0.37, y * 0.32, 1.15], STEEL);
    a.box([0.72, 0.03, 0.92], [0, 0.31, 1.15], 0xf0a8c8);
    for (let i = 0; i < 16; i += 1) a.ball(0.1, [(a.random() - 0.5) * 0.52, (a.random() - 0.5) * 0.46, 0.76 + a.random() * 0.16], any(a, TOYS), 1);
    a.box([0.012, 0.012, 0.3], [0.06, 0, 1.46], STEEL);
    for (let k = 0; k < 3; k += 1) a.tube([[0.06, 0, 1.3], [0.06 + Math.cos(k * 2.1) * 0.1, Math.sin(k * 2.1) * 0.1, 1.22], [0.06 + Math.cos(k * 2.1) * 0.05, Math.sin(k * 2.1) * 0.05, 1.14]], 0.012, STEEL, 4);
    return a;
  },
  grand_clock: () => {
    const a = new Carver(367, 0.3);
    a.box([0.5, 0.32, 0.42], [0, 0, 0.21], WALNUT, 0.02);
    a.box([0.36, 0.26, 1], [0, 0, 0.92], WALNUT, 0.015);
    a.box([0.24, 0.02, 0.78], [0, -0.135, 0.92], 0x2a1c14);
    a.box([0.014, 0.02, 0.5], [0, -0.15, 1], BRASS);
    a.cylinder(0.075, 0.02, [0, -0.145, 0.74], BRASS, 0, 14, { turn: [UP, 0, 0] });
    a.box([0.5, 0.32, 0.5], [0, 0, 1.67], WALNUT, 0.02);
    a.cylinder(0.19, 0.02, [0, -0.16, 1.67], CREAM, 0, 18, { turn: [UP, 0, 0] });
    a.box([0.016, 0.02, 0.14], [0, -0.185, 1.73], IRON);
    a.box([0.1, 0.02, 0.016], [0.04, -0.185, 1.67], IRON);
    a.lathe([[0.3, 0], [0.1, 0.16], [0, 0.2]], [0, 0, 1.92], WALNUT, 4, { turn: [0, 0, Math.PI / 4] });
    return a;
  },
  globe_stand: () => {
    const a = new Carver(368, 0.3);
    for (let k = 0; k < 3; k += 1) a.tube([[Math.cos(k * 2.1) * 0.24, Math.sin(k * 2.1) * 0.24, 0], [0, 0, 0.5]], 0.022, WALNUT, 6);
    a.ring(0.31, 0.02, [0, 0, 0.8], BRASS, 20, 5, [UP, 0.4, 0]);
    a.ball(0.27, [0, 0, 0.8], 0x4a7f94, 3);
    for (let i = 0; i < 9; i += 1) {
      const [turn, up] = [i * 2.4, -0.6 + i * 0.15];
      const flat = Math.sqrt(1 - up * up) * 0.225;
      a.ball(0.09, [Math.cos(turn) * flat, Math.sin(turn) * flat, 0.8 + up * 0.225], 0xb8a05a, 1, { rough: 0.3 });
    }
    return a;
  },
  lamp_dome: hanging(0.62, (a) => {
    a.lathe([[0.21, 0], [0.2, 0.05], [0.09, 0.16], [0.03, 0.2]], [0, 0, -0.16], WHITE, 14, { smooth: 50, paint: true });
    a.ball(0.065, [0, 0, -0.13], 0xffe6b4, 1, LIT);
  }),
  lamp_globe: hanging(0.5, (a) => a.ball(0.15, [0, 0, -0.13], 0xffeccc, 2, LIT)),
  lamp_neon: hanging(0.24, (a) => {
    a.box([0.9, 0.04, 0.03], [0, -0.05, 0], 0xf07ab8, 0, LIT);
    a.box([0.9, 0.04, 0.03], [0, 0.05, 0], 0x54d8d0, 0, LIT);
  }),
  lantern_red: hanging(0.34, (a) => {
    a.lathe([[0.08, 0], [0.17, 0.08], [0.19, 0.2], [0.17, 0.32], [0.08, 0.4]], [0, 0, -0.4], 0xe0442f, 12, { smooth: 60, glow: true });
    for (const z of [-0.42, -0.02]) a.cylinder(0.085, 0.03, [0, 0, z], IRON, 0, 10);
    a.box([0.02, 0.02, 0.14], [0, 0, -0.49], BRASS);
  }),
  lantern_paper: hanging(0.3, (a) => a.lathe([[0.1, 0], [0.16, 0.06], [0.16, 0.36], [0.1, 0.42]], [0, 0, -0.42], 0xf8e4b8, 4, { smooth: 20, glow: true })),
  chandelier: hanging(0.42, (a) => {
    a.lathe([[0, 0], [0.05, 0.06], [0.03, 0.18]], [0, 0, -0.2], BRASS, 9);
    for (let k = 0; k < 6; k += 1) {
      const [x, y] = [Math.cos((k / 6) * TAU), Math.sin((k / 6) * TAU)];
      a.tube([[0, 0, -0.12], [x * 0.16, y * 0.16, -0.2], [x * 0.3, y * 0.3, -0.1]], 0.012, BRASS, 5);
      a.cylinder(0.014, 0.08, [x * 0.3, y * 0.3, -0.1], CREAM, 0, 6);
      a.ball(0.03, [x * 0.3, y * 0.3, 0.01], 0xffe0a0, 1, { glow: true, stretch: [1, 1, 1.5] });
      a.ball(0.022, [x * 0.2, y * 0.2, -0.28], 0xe8f0f4, 1);
    }
  }),
  hanging_fern: hanging(0.44, (a) => {
    a.lathe([[0.08, 0], [0.15, 0.12], [0.16, 0.14]], [0, 0, -0.14], 0xb8623f, 10);
    for (let k = 0; k < 14; k += 1) a.leaf(0.5, 0.1, [0, 0, -0.02], [0.35 - (k % 3) * 0.4, 0, k * 2.4], LEAVES[1], LEAVES[0], 0.25);
  }),
  plane_mobile: hanging(0.5, (a) => {
    a.ball(0.09, [0, 0, -0.08], 0xd4544a, 1, { stretch: [0.7, 2.6, 0.75] });
    for (const z of [-0.12, 0.05]) a.box([0.66, 0.14, 0.015], [0, -0.06, z], 0xf0c04c, 0.004);
    a.box([0.26, 0.09, 0.012], [0, 0.2, -0.07], 0xf0c04c);
    a.box([0.012, 0.1, 0.11], [0, 0.2, -0.01], 0xf0c04c);
    a.box([0.26, 0.012, 0.03], [0, -0.25, -0.08], WALNUT, 0, { turn: [0, 0.6, 0] });
  }),
  window_box_red: windowBox(REDS, 380),
  window_box_mixed: windowBox(BLOOMS, 381),
  "window_box_red#far": distantWindowBox(REDS, 380),
  "window_box_mixed#far": distantWindowBox(BLOOMS, 381),
  wall_lantern: () => {
    const a = new Carver(382, 0);
    a.box([0.1, 0.03, 0.24], [0, -0.015, 0], IRON, 0.008);
    a.tube([[0, -0.02, 0.06], [0, -0.12, 0.16], [0, -0.2, 0.13]], 0.012, IRON, 5);
    a.lathe([[0.05, 0], [0.075, 0.2]], [0, -0.2, -0.12], 0xffdf9e, 6, LIT);
    a.lathe([[0.1, 0], [0.02, 0.09]], [0, -0.2, 0.08], IRON, 6);
    a.cylinder(0.055, 0.02, [0, -0.2, -0.14], IRON, 0, 6);
    return a;
  },
};
