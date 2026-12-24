import { describe, expect, it } from "vitest";
import { surfaceOf } from "../../cat/melt.ts";
import type { Vec } from "../../world/sculptor.ts";
import { Coat, type Tone } from "./coat.ts";
import { lobe } from "./pelt.ts";

const [ROWS, COLUMNS] = [9, 12];
const settle = surfaceOf([lobe([0, 0, 0], [1, 1, 1])]);
const grid = Array.from({ length: (ROWS + 1) * COLUMNS }, (_, i) => {
  const [lean, turn] = [0.05 + (Math.floor(i / COLUMNS) / ROWS) * (Math.PI - 0.1), ((i % COLUMNS) / COLUMNS) * Math.PI * 2];
  return settle([Math.sin(lean) * Math.cos(turn), Math.sin(lean) * Math.sin(turn), Math.cos(lean)]);
});
const cells = Array.from({ length: ROWS * COLUMNS }, (_, i) => {
  const next = i % COLUMNS === COLUMNS - 1 ? i + 1 - COLUMNS : i + 1;
  return [i, next, next + COLUMNS, i + COLUMNS] as const;
});
const first = Array.from({ length: COLUMNS }, (_, column) => column);
const ends = [first.toReversed(), first.map((column) => ROWS * COLUMNS + column)];

const REACH = 0.15;
const NEARBY: readonly Vec[] = [[0, 0, 0], ...[-REACH, REACH].flatMap((step): Vec[] => [[step, 0, 0], [0, step, 0], [0, 0, step]])];

const COATS: Readonly<Record<string, Tone>> = {
  "one colour": () => 1,
  "a slanted half": ([x, , z]) => (x + z * 0.4 > 0.1 ? 1 : 2),
  "three patches that meet": ([x, y]) => (x > 0.13 ? 1 : y > 0.07 ? 2 : 3),
  "stripes and spots": ([x, y, z]) => (Math.hypot(x - 0.8, y - 0.5, z) < 0.3 ? 3 : Math.sin(z * 7) > 0.2 ? 1 : 2),
};

describe.each(Object.entries(COATS))("a coat of %s", (_, toneAt) => {
  it("has no holes and no patch inside out", () => {
    const { patches } = new Coat(grid, cells, ends, settle, toneAt);
    const sides = patches.flatMap(({ corners }) => corners.map((corner, i) => [corner, corners[(i + 1) % corners.length]!] as const));
    const there = new Set(sides.map(([from, to]) => `${from}-${to}`));
    expect(there.size).toBe(sides.length);
    expect(sides.filter(([from, to]) => !there.has(`${to}-${from}`))).toEqual([]);
  });

  it("changes its colour where the pattern does", () => {
    const { spots, patches } = new Coat(grid, cells, ends, settle, toneAt);
    const astray = patches.filter(({ corners, tone }) => {
      const heart = [0, 1, 2].map((axis) => corners.reduce((sum, corner) => sum + spots[corner]!.point[axis]!, 0) / corners.length);
      return !NEARBY.some((step) => {
        const { point, out } = settle([heart[0]! + step[0], heart[1]! + step[1], heart[2]! + step[2]]);
        return toneAt(point, out) === tone;
      });
    });
    expect(astray).toEqual([]);
  });
});
