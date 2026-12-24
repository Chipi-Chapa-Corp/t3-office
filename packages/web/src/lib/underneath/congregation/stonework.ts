import type { Carver } from "../../world/carver.ts";
import { blend, type Vec } from "../../world/sculptor.ts";
import { TAU } from "../../world/shopJoinery.ts";

const [STONE, DARK, WORN, JOINT] = [0x5c554b, 0x474139, 0xa19b8b, 0x0b0a08] as const;

function masonry(a: Carver, wide: number, deep: number, columns: number, rows: number, wear: number): void {
  const lines = Array.from({ length: columns + 1 }, (_, i) => -wide / 2 + (i * wide) / columns);
  for (let row = 0; row < rows; row += 1) {
    const slip = row % 2 ? wide / columns / 2 : 0;
    for (let column = 0; column < columns + (slip ? 1 : 0); column += 1) {
      const [x0, x1] = [Math.max(-wide / 2, lines[column]! - slip), Math.min(wide / 2, (lines[column + 1] ?? wide / 2 + slip) - slip)];
      if (x1 - x0 < 0.05) continue;
      const middle = (x0 + x1) / 2;
      const worn = wear * Math.exp(-((middle / (wide * 0.24)) ** 2));
      const size: Vec = [x1 - x0 - 0.022, deep / rows - 0.022, 0.16];
      const at: Vec = [middle + (a.random() - 0.5) * 0.008, ((row + 0.5) * deep) / rows, -0.08 - worn * 0.022 - a.random() * 0.006];
      a.box(size, at, blend(blend(DARK, STONE, a.random()), WORN, worn * 0.8), 0.014 + worn * 0.012);
    }
  }
}

export function column(a: Carver): void {
  a.box([3.3, 3.3, 0.34], [0, 0, 0.17], DARK, 0.05);
  a.lathe([[1.62, 0.34], [1.66, 0.46], [1.58, 0.6], [1.36, 0.68], [1.34, 0.8], [1.44, 0.92], [1.38, 1.04], [1.12, 1.12]], [0, 0, 0], STONE, 24, { smooth: 35, isOpen: true });
  for (let i = 0; i < 8; i += 1) {
    const angle = (i / 8) * TAU;
    a.lathe([[0.3, 1.1], [0.24, 1.3], [0.24, 15.2], [0.3, 15.34], [0.24, 15.48], [0.24, 31]], [Math.cos(angle) * 0.86, Math.sin(angle) * 0.86, 0], i % 2 ? STONE : blend(STONE, DARK, 0.4), 9, { smooth: 60, isOpen: true });
  }
  a.cylinder(0.84, 30, [0, 0, 1], DARK, 0, 12);
}

export function shaft(a: Carver): void {
  for (let i = 0; i < 8; i += 1) {
    const angle = (i / 8) * TAU;
    a.cylinder(0.24, 31, [Math.cos(angle) * 0.86, Math.sin(angle) * 0.86, 0], i % 2 ? STONE : blend(STONE, DARK, 0.4), 0, 9, { smooth: 60 });
  }
  a.cylinder(0.84, 31, [0, 0, 0], DARK, 0, 12);
}

export function paving(a: Carver, wide: number, deep: number, columns: number, rows: number, wear: number): void {
  a.box([wide, deep, 0.02], [0, deep / 2, -0.13], JOINT);
  masonry(a, wide, deep, columns, rows, wear);
}

export function tread(a: Carver, wide: number, deep: number, high: number, at: Vec, row: number): void {
  const stones = 3 + (row % 2);
  const cuts = Array.from({ length: stones + 1 }, (_, i) => (i === 0 || i === stones ? i / stones : (i + (a.random() - 0.5) * 0.3) / stones));
  for (let i = 0; i < stones; i += 1) {
    const [from, to] = [cuts[i]! * wide, cuts[i + 1]! * wide];
    const middle = (from + to) / 2 - wide / 2;
    const worn = Math.exp(-((middle / (wide * 0.26)) ** 2));
    a.box([to - from - 0.012, deep, high], [at[0] + middle, at[1], at[2] - high / 2 - worn * 0.012], blend(blend(DARK, STONE, a.random()), WORN, worn * 0.55), 0.016);
  }
}

export function coping(a: Carver, size: Vec, at: Vec): void {
  const isAcross = size[0] > size[1];
  const long = isAcross ? size[0] : size[1];
  const stones = Math.max(1, Math.round(long / 1.3));
  for (let i = 0; i < stones; i += 1) {
    const along = ((i + 0.5) / stones - 0.5) * long;
    const length = long / stones - 0.014;
    a.box(isAcross ? [length, size[1] + 0.12, 0.13] : [size[0] + 0.12, length, 0.13], [at[0] + (isAcross ? along : 0), at[1] + (isAcross ? 0 : along), at[2] + size[2] / 2], blend(STONE, WORN, a.random() * 0.25), 0.028);
  }
  const courses = Math.max(1, Math.round(size[2] / 0.34));
  for (let course = 0; course < courses; course += 1) for (let i = 0; i <= stones; i += 1) {
    const [from, to] = [Math.max(0, i - (course % 2) * 0.5), Math.min(stones, i + 1 - (course % 2) * 0.5)];
    if (to - from < 0.2) continue;
    const along = ((from + to) / 2 / stones - 0.5) * long;
    const length = ((to - from) / stones) * long - 0.016;
    const tall = size[2] / courses - 0.016;
    a.box(isAcross ? [length, size[1], tall] : [size[0], length, tall], [at[0] + (isAcross ? along : 0), at[1] + (isAcross ? 0 : along), at[2] - size[2] / 2 + ((course + 0.5) * size[2]) / courses], blend(DARK, STONE, a.random()), 0.018);
  }
}
