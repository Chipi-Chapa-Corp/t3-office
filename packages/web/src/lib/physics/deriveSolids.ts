import type { SolidShape } from "@t3-office/protocol";
import { HeightGrid } from "./heightGrid.ts";

const CELL = 0.025;
const TOLERANCE = 0.05;
const UPPER_TOLERANCE = 0.1;
const LEVEL_STEP = 0.3;
const SAME_LEVEL_SHARE = 0.9;
const MARGIN = 6 * CELL;
const OVERHANG_FROM = 1.2;
const HIGHEST_OVERHANG = 2.6;
const OVERHANG_STEP = 0.2;

interface Span {
  readonly col0: number;
  readonly col1: number;
  readonly row0: number;
  readonly row1: number;
}

function roundShape(shape: SolidShape): SolidShape {
  const round = (value: number) => Math.round(value * 1000) / 1000;
  return {
    x: round(shape.x),
    z: round(shape.z),
    halfW: round(shape.halfW),
    halfD: round(shape.halfD),
    round: round(shape.round),
    bottom: round(shape.bottom),
    top: round(shape.top),
  };
}

function splitIntoLevels(heights: readonly number[]): number[][] {
  const bands: number[][] = [];
  for (const height of heights.toSorted((a, b) => a - b)) {
    const band = bands.at(-1);
    if (band && height - band[0]! <= LEVEL_STEP) band.push(height);
    else bands.push([height]);
  }
  let above = heights.length;
  return bands.filter((band, i) => {
    const isAlmostAsWideAsNext = i < bands.length - 1 && (above - band.length) / above > SAME_LEVEL_SHARE;
    if (!isAlmostAsWideAsNext) above -= band.length;
    return !isAlmostAsWideAsNext;
  });
}

function median(values: readonly number[]): number {
  return values.toSorted((a, b) => a - b)[Math.floor(values.length / 2)]!;
}

function largestRectangleAround(grid: HeightGrid, seed: number, allowed: Uint8Array, wanted: Uint8Array): Span {
  const { cols, rows } = grid;
  const seedCol = seed % cols;
  const seedRow = Math.floor(seed / cols);
  const sums = new Int32Array((cols + 1) * (rows + 1));
  for (let row = 0; row < rows; row += 1) {
    for (let col = 0; col < cols; col += 1) {
      sums[(row + 1) * (cols + 1) + col + 1] =
        wanted[row * cols + col]! +
        sums[row * (cols + 1) + col + 1]! +
        sums[(row + 1) * (cols + 1) + col]! -
        sums[row * (cols + 1) + col]!;
    }
  }
  const countWanted = ({ col0, col1, row0, row1 }: Span) =>
    sums[(row1 + 1) * (cols + 1) + col1 + 1]! -
    sums[row0 * (cols + 1) + col1 + 1]! -
    sums[(row1 + 1) * (cols + 1) + col0]! +
    sums[row0 * (cols + 1) + col0]!;
  const runAt = (row: number) => {
    let col0 = seedCol;
    let col1 = seedCol;
    if (!allowed[row * cols + seedCol]) return null;
    while (col0 > 0 && allowed[row * cols + col0 - 1]) col0 -= 1;
    while (col1 < cols - 1 && allowed[row * cols + col1 + 1]) col1 += 1;
    return { col0, col1 };
  };
  let best: Span = { col0: seedCol, col1: seedCol, row0: seedRow, row1: seedRow };
  let bestCount = countWanted(best);
  let upper = { col0: 0, col1: cols - 1 };
  for (let row0 = seedRow; row0 >= 0; row0 -= 1) {
    const top = runAt(row0);
    if (!top) break;
    upper = { col0: Math.max(upper.col0, top.col0), col1: Math.min(upper.col1, top.col1) };
    let { col0, col1 } = upper;
    for (let row1 = seedRow; row1 < rows; row1 += 1) {
      const run = runAt(row1);
      if (!run) break;
      col0 = Math.max(col0, run.col0);
      col1 = Math.min(col1, run.col1);
      const span = { col0, col1, row0, row1 };
      const count = countWanted(span);
      if (count > bestCount) {
        best = span;
        bestCount = count;
      }
    }
  }
  return best;
}

function least(values: Iterable<number>): number {
  let found = Infinity;
  for (const value of values) found = Math.min(found, value);
  return found;
}

function greatest(values: Iterable<number>): number {
  let found = -Infinity;
  for (const value of values) found = Math.max(found, value);
  return found;
}

function distanceToShape(shape: SolidShape, x: number, z: number): number {
  const dx = Math.max(0, Math.abs(x - shape.x) - shape.halfW);
  const dz = Math.max(0, Math.abs(z - shape.z) - shape.halfD);
  return Math.hypot(dx, dz) - shape.round;
}

function coverWithShapes(
  grid: HeightGrid,
  mask: Uint8Array,
  { bottom, top }: Pick<SolidShape, "bottom" | "top">,
  tolerance: number,
): SolidShape[] {
  const half = CELL / 2;
  const cells = [...mask.keys()].filter((index) => mask[index]);
  if (cells.length === 0) return [];
  const toMask = grid.distanceTo((index) => mask[index] === 1);
  const allowed = Uint8Array.from(toMask, (distance) => (distance <= tolerance ? 1 : 0));
  const depth = grid.distanceTo((index) => allowed[index] === 0);
  const wanted = Uint8Array.from(mask);
  const shapes: SolidShape[] = [];
  let remaining = cells;
  while (remaining.length > 0) {
    const seed = remaining.reduce((best, index) => (depth[index]! > depth[best]! ? index : best));
    const span = largestRectangleAround(grid, seed, allowed, wanted);
    const seedX = grid.x(seed);
    const seedZ = grid.z(seed);
    const insideRect: number[] = [];
    const insideCircle: number[] = [];
    for (const index of cells) {
      const col = index % grid.cols;
      const row = Math.floor(index / grid.cols);
      if (col >= span.col0 && col <= span.col1 && row >= span.row0 && row <= span.row1) insideRect.push(index);
      if (Math.hypot(grid.x(index) - seedX, grid.z(index) - seedZ) < depth[seed]!) insideCircle.push(index);
    }
    const countWanted = (indices: readonly number[]) => indices.filter((index) => wanted[index]).length;
    let shape: SolidShape;
    if (countWanted(insideCircle) > countWanted(insideRect)) {
      const round = greatest(insideCircle.map((i) => Math.hypot(grid.x(i) - seedX, grid.z(i) - seedZ))) + half;
      shape = { x: seedX, z: seedZ, halfW: 0, halfD: 0, round, bottom, top };
    } else {
      const xs = insideRect.map((index) => grid.x(index));
      const zs = insideRect.map((index) => grid.z(index));
      const x0 = least(xs) - half;
      const x1 = greatest(xs) + half;
      const z0 = least(zs) - half;
      const z1 = greatest(zs) + half;
      shape = {
        x: (x0 + x1) / 2,
        z: (z0 + z1) / 2,
        halfW: (x1 - x0) / 2,
        halfD: (z1 - z0) / 2,
        round: 0,
        bottom,
        top,
      };
    }
    shapes.push(shape);
    for (const index of remaining) {
      if (distanceToShape(shape, grid.x(index), grid.z(index)) <= 0) wanted[index] = 0;
    }
    remaining = remaining.filter((index) => distanceToShape(shape, grid.x(index), grid.z(index)) > tolerance);
  }
  return shapes;
}

export function shapesFromTriangles(
  positions: ArrayLike<number>,
  index: ArrayLike<number> | null,
): SolidShape[] {
  let [minX, minZ, maxX, maxZ] = [Infinity, Infinity, -Infinity, -Infinity];
  for (let i = 0; i < positions.length; i += 3) {
    minX = Math.min(minX, positions[i]!);
    maxX = Math.max(maxX, positions[i]!);
    minZ = Math.min(minZ, positions[i + 2]!);
    maxZ = Math.max(maxZ, positions[i + 2]!);
  }
  const snap = (value: number) => Math.floor(value / CELL) * CELL;
  const grid = new HeightGrid(snap(minX - MARGIN), snap(minZ - MARGIN), maxX + MARGIN, maxZ + MARGIN, CELL, () => 0, HIGHEST_OVERHANG);
  grid.addTriangles(positions, index, 0);
  const isStanding = (i: number) => grid.bottom[i]! < OVERHANG_FROM;
  const bands = splitIntoLevels([...grid.top.filter((height, i) => height > 0 && isStanding(i))]);
  const standing = bands.flatMap((band, level) => {
    const from = level === 0 ? 0 : band[0]!;
    const mask = Uint8Array.from(grid.top, (height, i) => (height >= from && isStanding(i) ? 1 : 0));
    return coverWithShapes(grid, mask, { bottom: 0, top: median(band) }, level === 0 ? TOLERANCE : UPPER_TOLERANCE);
  });
  const overhanging: SolidShape[] = [];
  for (let from = OVERHANG_FROM; from < HIGHEST_OVERHANG; from += OVERHANG_STEP) {
    const isAtLevel = (_: number, i: number) => grid.bottom[i]! >= from && grid.bottom[i]! < from + OVERHANG_STEP;
    const mask = Uint8Array.from(grid.bottom, (_, i) => (isAtLevel(_, i) ? 1 : 0));
    const range = {
      bottom: least(grid.bottom.filter(isAtLevel)),
      top: greatest(grid.top.filter(isAtLevel)),
    };
    overhanging.push(...coverWithShapes(grid, mask, range, TOLERANCE));
  }
  return [...standing, ...overhanging].map(roundShape);
}
