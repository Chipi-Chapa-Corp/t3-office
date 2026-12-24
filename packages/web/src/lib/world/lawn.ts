import type { Quad } from "./plan.ts";

export const PATCH = 4;
const CELLS_PER_PATCH = 8;
const CELL = PATCH / CELLS_PER_PATCH;

export type LawnPatch = readonly [column: number, row: number];

export function findLawn(area: Quad, covered: readonly Quad[], lawns: readonly Quad[]): LawnPatch[] {
  const [firstColumn, firstRow] = [Math.floor(area.x0 / PATCH), Math.floor(area.z0 / PATCH)];
  const [columns, rows] = [Math.ceil(area.x1 / PATCH) - firstColumn, Math.ceil(area.z1 / PATCH) - firstRow];
  const across = columns * CELLS_PER_PATCH;
  const bare = new Uint8Array(across * rows * CELLS_PER_PATCH);
  const mark = ({ x0, x1, z0, z1 }: Quad, value: number) => {
    const cellAt = (edge: number, first: number, count: number) => Math.min(count, Math.max(0, Math.round(edge / CELL) - first * CELLS_PER_PATCH));
    const [left, right] = [cellAt(x0, firstColumn, across), cellAt(x1, firstColumn, across)];
    const bottom = cellAt(z1, firstRow, rows * CELLS_PER_PATCH);
    for (let row = cellAt(z0, firstRow, bottom); row < bottom; row += 1) bare.fill(value, row * across + left, row * across + Math.max(left, right));
  };
  mark(area, 1);
  for (const quad of covered) mark(quad, 0);
  for (const quad of lawns) mark(quad, 1);
  const patches: LawnPatch[] = [];
  for (let patch = 0; patch < columns * rows; patch += 1) {
    const [column, row] = [patch % columns, Math.floor(patch / columns)];
    for (let line = 0; line < CELLS_PER_PATCH; line += 1) {
      const start = (row * CELLS_PER_PATCH + line) * across + column * CELLS_PER_PATCH;
      if (!bare.subarray(start, start + CELLS_PER_PATCH).includes(1)) continue;
      patches.push([firstColumn + column, firstRow + row]);
      break;
    }
  }
  return patches;
}
