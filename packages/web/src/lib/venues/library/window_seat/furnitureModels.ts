import { Carver } from "../../../world/carver.ts";
import { blend, type Vec } from "../../../world/sculptor.ts";
import { candle } from "../fire.ts";
import { fill } from "../rotundaModels.ts";
import { RECESS } from "./plan.ts";

const PAIR = [-1, 1] as const;
const TAU = Math.PI * 2;
const UPRIGHT = Math.PI / 2;
const WOOD = { plain: 0x7a5236, dark: 0x4a3024 } as const;
const MOREEN = { plain: 0x9a2f2c, deep: 0x5c1a1c } as const;
const GOLD = 0xd0a653;
const LEATHER = { plain: 0x3f5a4c, deep: 0x22342c } as const;
const CHINA = 0xf1ece0;
const RUG = { ground: 0x7d2a2a, field: 0x24384a, cream: 0xdcc9a0, sage: 0x6e7f5a } as const;

function tufts(across: number, along: number): number {
  const [x, y] = [Math.abs(Math.sin(across * Math.PI)), Math.abs(Math.sin(along * Math.PI))];
  return (x * y) ** 0.45;
}

function cushion(): Carver {
  const a = new Carver(1703, 0.1);
  const [wide, deep, columns, rows] = [RECESS.half * 2 - 0.08, RECESS.deep - 0.18, 7, 3];
  const [fine, coarse] = [columns * 6, rows * 6];
  a.sheet(Array.from({ length: coarse + 1 }, (_, row): Vec[] => Array.from({ length: fine + 1 }, (__, column): Vec => {
    const [x, y] = [(column / fine - 0.5) * wide, 0.03 + (row / coarse - 0.5) * deep];
    const edge = Math.min(1, Math.min(column, fine - column, row, coarse - row) / 2);
    return [x, y, 0.045 + 0.055 * edge ** 0.5 + 0.028 * edge * tufts((column / fine) * columns, (row / coarse) * rows)];
  })), [0, 0, -5], () => ({ color: MOREEN.plain }), 80);
  a.box([wide, deep, 0.05], [0, 0.03, 0.025], MOREEN.deep, 0.015);
  const hem: Vec[] = [[-wide / 2, 0.03 - deep / 2, 0.048], [wide / 2, 0.03 - deep / 2, 0.048], [wide / 2, 0.03 + deep / 2, 0.048], [-wide / 2, 0.03 + deep / 2, 0.048]];
  a.tube(hem, 0.009, GOLD, 7, { isClosed: true });
  for (let column = 1; column < columns; column += 1) for (let row = 1; row < rows; row += 1) {
    a.ball(0.013, [(column / columns - 0.5) * wide, 0.03 + (row / rows - 0.5) * deep, 0.103], MOREEN.deep, 1, { stretch: [1, 1, 0.6], smooth: 80 });
  }
  for (const s of PAIR) pillow(a, [s * (RECESS.half - 0.16), 0.02, 0.31], s);
  return a;
}

function pillow(a: Carver, at: Vec, side: number): void {
  a.at(at, [0, side * 0.26, 0], () => {
    const steps = 10;
    const face = (bulge: number) => Array.from({ length: steps + 1 }, (_, row): Vec[] => Array.from({ length: steps + 1 }, (__, column): Vec => {
      const [y, up] = [(column / steps) * 2 - 1, (row / steps) * 2 - 1];
      const full = ((1 - y ** 2) * (1 - up ** 2)) ** 0.42;
      const pull = 1 - 0.09 * (1 - Math.abs(y * up));
      return [bulge * full, y * 0.24 * pull, up * 0.2 * pull];
    }));
    const stripes = (_: number, column: number) => ({ color: column % 5 === 2 ? MOREEN.plain : GOLD });
    for (const bulge of [-0.085, 0.085]) a.sheet(face(bulge), [0, 0, 0], stripes, 80);
    for (const y of PAIR) for (const up of PAIR) {
      a.ball(0.014, [0, y * 0.243, up * 0.203], MOREEN.deep, 1, { smooth: 80 });
      a.lathe([[0.006, 0], [0.014, 0.012], [0.017, 0.05], [0, 0.05]], [0, y * 0.246, up * 0.203 - 0.06], MOREEN.plain, 9, { smooth: 50 });
    }
  });
}

function curtain(): Carver {
  const a = new Carver(1704, 0.2);
  const [folds, levels, high] = [48, 7, RECESS.head - 0.06];
  const rows = Array.from({ length: levels + 1 }, (_, row): Vec[] => Array.from({ length: folds + 1 }, (__, i): Vec => {
    const [along, fall] = [i / folds, 1 - row / levels];
    const deep = 0.024 + 0.026 * fall + 0.007 * Math.sin(along * 23);
    return [along + 0.006 * fall * Math.sin(along * 31), deep * Math.sin(along * TAU * 8 + 0.35 * Math.sin(row * 0.9 + along * 7)), 0.03 + (row / levels) * (high - 0.03)];
  }));
  for (const [side, dull] of [[40, 0], [-40, 0.4]] as const) a.sheet(rows, [0.5, side, 1], (row, column) => ({ color: row === 0 ? blend(GOLD, MOREEN.deep, 0.25) : blend(MOREEN.plain, MOREEN.deep, dull + (column % 6) * 0.05) }), 70);
  for (let i = 0; i < 9; i += 1) a.ring(0.032, 0.005, [i / 8, 0, high + 0.02], GOLD, 12, 5, [0, UPRIGHT, 0]);
  return a;
}

function bookcase(): Carver {
  const a = new Carver(1705, 0.2);
  a.box([1.3, 0.04, 2.1], [0, 0.17, 1.05], WOOD.dark);
  a.box([1.42, 0.4, 0.12], [0, -0.01, 0.06], WOOD.dark, 0.014);
  for (const x of PAIR) {
    a.box([0.06, 0.36, 2.06], [x * 0.655, 0, 1.09], WOOD.plain, 0.008);
    for (const s of PAIR) a.tube([[x * 0.655 + s * 0.013, -0.181, 0.2], [x * 0.655 + s * 0.013, -0.181, 2]], 0.007, WOOD.dark, 6);
  }
  for (let row = 0; row < 6; row += 1) {
    a.box([1.26, 0.34, 0.03], [0, 0, 0.115 + row * 0.39], WOOD.plain, 0.006);
    if (row < 5) fill(a, -0.61, 0.61, 0.131 + row * 0.39, -0.14, 0.33, 0.055, true);
  }
  a.box([1.4, 0.4, 0.05], [0, -0.01, 2.14], WOOD.plain, 0.014);
  for (let i = 0; i < 22; i += 1) a.box([0.03, 0.02, 0.028], [-0.64 + i * 0.061, -0.212, 2.178], WOOD.plain, 0.004);
  a.box([1.5, 0.46, 0.06], [0, -0.02, 2.222], WOOD.dark, 0.022);
  return a;
}

function table(): Carver {
  const a = new Carver(1707, 0.3);
  a.lathe([[0, 0], [0.56, 0], [0.6, 0.008], [0.62, 0.02], [0.61, 0.034], [0.59, 0.04], [0, 0.04]], [0, 0, 0.72], WOOD.plain, 44, { smooth: 40 });
  a.ring(0.53, 0.0035, [0, 0, 0.76], GOLD, 44, 4);
  a.lathe([[0.075, 0.14], [0.1, 0.2], [0.09, 0.28], [0.05, 0.34], [0.045, 0.4], [0.07, 0.48], [0.08, 0.56], [0.055, 0.62], [0.06, 0.66], [0.2, 0.7], [0.2, 0.72]], [0, 0, 0], WOOD.dark, 24, { smooth: 55 });
  for (let i = 0; i < 3; i += 1) a.at([0, 0, 0], [0, 0, (i / 3) * TAU + 0.5], () => {
    a.tube([[0.06, 0, 0.24], [0.17, 0, 0.23], [0.28, 0, 0.13], [0.38, 0, 0.045]], 0.027, WOOD.dark, 9);
    a.ball(0.036, [0.4, 0, 0.036], GOLD, 2, { smooth: 80 });
    for (const y of [-0.02, 0, 0.02]) a.tube([[0.36, y * 0.6, 0.07], [0.41, y, 0.074], [0.436, y * 1.1, 0.03]], 0.008, WOOD.dark, 6);
  });
  candle(a, [-0.2, 0.14, 0.76], 0.12);
  a.lathe([[0.05, 0], [0.09, 0.006], [0.128, 0.016], [0.13, 0.019], [0.088, 0.011], [0, 0.008]], [0.2, 0.02, 0.76], CHINA, 28, { smooth: 60 });
  a.ring(0.126, 0.0022, [0.2, 0.02, 0.7785], 0x3f6f9a, 28, 4);
  a.ball(0.052, [0.17, 0.035, 0.798], 0xb9752f, 3, { stretch: [1.25, 0.9, 0.72], rough: 0.05, smooth: 80 });
  a.tube([[0.13, 0.035, 0.832], [0.17, 0.03, 0.838], [0.21, 0.035, 0.832]], 0.005, 0xe8c78a, 5);
  for (let i = 0; i < 14; i += 1) a.ball(0.004 + a.random() * 0.004, [0.24 + a.random() * 0.12, -0.05 + a.random() * 0.1 - (i > 9 ? 0.12 : 0), i > 9 ? 0.764 : 0.779], 0xe3c08a, 1, { rough: 0.3 });
  return a;
}

function armchair(): Carver {
  const a = new Carver(1713, 0.3);
  const [turns, levels] = [30, 6];
  const spot = (i: number, reach: number): readonly [number, number] => {
    const angle = -0.35 + (i / turns) * (Math.PI + 0.7);
    return [Math.cos(angle) * reach, Math.sin(angle) * reach * 0.95];
  };
  const top = (i: number) => 0.62 + 0.46 * Math.sin((i / turns) * Math.PI) ** 2.6;
  const wall = (reach: (row: number, i: number) => number) => Array.from({ length: levels + 1 }, (_, row): Vec[] => Array.from({ length: turns + 1 }, (__, i): Vec => {
    const up = 0.2 + (row / levels) * (top(i) - 0.2);
    return [...spot(i, reach(row, i)), up] as const;
  }));
  a.sheet(wall((row, i) => 0.33 - 0.028 * tufts((i / turns) * 6, (row / levels) * 2) + 0.02 * (row / levels)), [0, 0, 60], () => ({ color: LEATHER.plain }), 80);
  a.sheet(wall((row) => 0.39 + 0.035 * (row / levels)), [0, 0, 0.5], () => ({ color: LEATHER.plain }), 80);
  a.tube(Array.from({ length: turns + 1 }, (_, i): Vec => [...spot(i, 0.383), top(i)]), 0.043, LEATHER.plain, 10);
  for (let i = 0; i <= turns; i += 1) a.ball(0.0065, [...spot(i, 0.398), 0.215], GOLD, 1, { smooth: 80 });
  for (let button = 1; button < 6; button += 1) a.ball(0.012, [...spot((button / 6) * turns, 0.334), 0.2 + (top((button / 6) * turns) - 0.2) / 2], LEATHER.deep, 1, { smooth: 80 });
  a.lathe([[0, 0], [0.31, 0], [0.335, 0.025], [0.335, 0.07], [0.3, 0.105], [0.18, 0.125], [0, 0.13]], [0, -0.03, 0.33], blend(LEATHER.plain, 0xffffff, 0.05), 32, { smooth: 80 });
  a.ring(0.334, 0.006, [0, -0.03, 0.42], LEATHER.deep, 32, 6);
  a.lathe([[0.36, 0], [0.38, 0.02], [0.38, 0.11], [0.36, 0.13]], [0, 0, 0.2], LEATHER.deep, 32, { smooth: 50 });
  for (const [x, y] of [[-0.25, -0.24], [0.25, -0.24], [-0.24, 0.24], [0.24, 0.24]] as const) a.lathe([[0.01, 0], [0.02, 0.012], [0.017, 0.03], [0.026, 0.12], [0.034, 0.17], [0.03, 0.21]], [x, y, 0], WOOD.dark, 14, { smooth: 55 });
  a.at([0.36, 0.02, 0.69], [0, 0.12, 0.1], () => {
    const plaid = [0xb8a27a, 0x7d5a4a, 0x4f6472] as const;
    const shawl = Array.from({ length: 13 }, (_, row): Vec[] => Array.from({ length: 9 }, (__, column): Vec => {
      const along = (row / 12 - 0.5) * 2;
      return [along * 0.19 + 0.01 * Math.sin(column * 1.3), (column / 8 - 0.5) * 0.3, -0.3 * Math.abs(along) ** 1.8 + 0.008 * Math.sin(column * 1.7 + row)];
    }));
    for (const side of [-9, 9]) a.sheet(shawl, [0, 0, side], (row, column) => ({ color: plaid[row % 4 === 0 ? 1 : column % 3 === 0 ? 2 : 0]! }), 80);
  });
  return a;
}

function rug(): Carver {
  const a = new Carver(1714, 0.05);
  const [columns, rows, knot] = [42, 28, 0.05];
  const woven = (column: number, row: number): number => {
    const rim = Math.min(column, columns - 1 - column, row, rows - 1 - row);
    if (rim === 0 || rim === 5) return RUG.cream;
    if (rim < 5) return rim === 2 || rim === 3 ? ((column + row) % 4 < 2 ? RUG.cream : RUG.sage) : RUG.field;
    const [x, y] = [Math.abs(column - (columns - 1) / 2), Math.abs(row - (rows - 1) / 2)];
    const ring = Math.floor((x * 0.62 + y) / 2.1);
    return ring === 0 ? RUG.cream : ring === 1 ? RUG.field : ring === 3 ? RUG.sage : (column * 3 + row * 5) % 11 === 0 ? RUG.cream : RUG.ground;
  };
  const grid = Array.from({ length: rows + 1 }, (_, row): Vec[] => Array.from({ length: columns + 1 }, (__, column): Vec => [(column - columns / 2) * knot, (row - rows / 2) * knot, 0.014]));
  a.sheet(grid, [0, 0, -4], (row, column) => ({ color: blend(woven(column, row), WOOD.dark, a.random() * 0.12) }));
  a.box([columns * knot, rows * knot, 0.012], [0, 0, 0.007], RUG.ground, 0.003);
  for (const s of PAIR) for (let i = 0; i < 46; i += 1) {
    const y = ((i + 0.5) / 46 - 0.5) * rows * knot;
    a.box([0.055, 0.007, 0.005], [s * (columns * knot * 0.5 + 0.026), y, 0.006], RUG.cream, 0, { turn: [0, 0, (a.random() - 0.5) * 0.5] });
  }
  return a;
}

export const FURNITURE = { seat_cushion: cushion, seat_bookcase: bookcase, seat_table: table, seat_armchair: armchair };
export const DRAPERY = { seat_curtain: curtain, seat_rug: rug };
