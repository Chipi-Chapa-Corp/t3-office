export type Point = readonly [x: number, y: number, z: number];

export interface Grid {
  readonly low: Point;
  readonly size: Point;
  readonly cell: number;
}

const AXES = [0, 1, 2] as const;
const FAR = 1e6;
const NUDGE = 1e-5;
const LOOKS_AROUND = 12;

const span = Array.from({ length: LOOKS_AROUND * 2 + 1 }, (_, i) => i - LOOKS_AROUND);
const outwards = span
  .flatMap((x) => span.flatMap((y) => span.map((z) => ({ step: [x, y, z] as const, away: Math.hypot(x, y, z) }))))
  .filter(({ away }) => away > 0 && away <= LOOKS_AROUND)
  .sort((a, b) => a.away - b.away);

export function gridAround(triangles: Float32Array, cell: number, margin: number): Grid {
  const [low, high] = [[FAR, FAR, FAR], [-FAR, -FAR, -FAR]];
  triangles.forEach((value, i) => {
    low[i % 3] = Math.min(low[i % 3]!, value);
    high[i % 3] = Math.max(high[i % 3]!, value);
  });
  const from = low.map((value) => value - margin) as unknown as Point;
  return { low: from, cell, size: AXES.map((axis) => Math.ceil((high[axis]! + margin - from[axis]) / cell)) as unknown as Point };
}

export interface Window {
  readonly grid: Grid;
  readonly from: Point;
}

export function windowAround({ low, size, cell }: Grid, points: Float32Array): Window | null {
  const [from, to] = [[FAR, FAR, FAR], [-FAR, -FAR, -FAR]];
  for (let i = 0; i < points.length; i += 1) {
    const axis = (i % 3) as 0 | 1 | 2;
    const at = (points[i]! - low[axis]) / cell;
    if (at < from[axis]!) from[axis] = at;
    if (at > to[axis]!) to[axis] = at;
  }
  const start = AXES.map((axis) => Math.max(0, Math.floor(from[axis]!) - 1)) as unknown as Point;
  const wide = AXES.map((axis) => Math.min(size[axis] - 1, Math.ceil(to[axis]!) + 1) - start[axis] + 1) as unknown as Point;
  return wide.some((length) => length < 1) ? null : { from: start, grid: { low: AXES.map((axis) => low[axis] + start[axis] * cell) as unknown as Point, size: wide, cell } };
}

export function sharedCells({ size }: Grid, isFull: Uint8Array, { grid, from }: Window, isPart: Uint8Array): Point[] {
  const shared: Point[] = [];
  for (let z = 0, at = 0; z < grid.size[2]; z += 1) for (let y = 0; y < grid.size[1]; y += 1) {
    const row = from[0] + size[0] * (y + from[1] + size[1] * (z + from[2]));
    for (let x = 0; x < grid.size[0]; x += 1, at += 1) if (isPart[at] && isFull[row + x]) shared.push([x, y, z]);
  }
  return shared;
}

export function isAnyFull({ size }: Grid, isFull: Uint8Array, { grid, from }: Window): boolean {
  for (let z = 0; z < grid.size[2]; z += 1) for (let y = 0; y < grid.size[1]; y += 1) {
    const row = from[0] + size[0] * (y + from[1] + size[1] * (z + from[2]));
    for (let x = 0; x < grid.size[0]; x += 1) if (isFull[row + x]) return true;
  }
  return false;
}

export function fill({ low, size, cell }: Grid, triangles: Float32Array): Uint8Array {
  const votes = new Uint8Array(size[0] * size[1] * size[2]);
  const strides = [1, size[0], size[0] * size[1]] as const;
  for (const axis of AXES) {
    const [u, v] = [((axis + 1) % 3) as 0 | 1 | 2, ((axis + 2) % 3) as 0 | 1 | 2];
    const [wide, tall] = [size[u], size[v]];
    const latest = new Int32Array(wide * tall).fill(-1);
    const [heights, turns, earlier]: [number[], number[], number[]] = [[], [], []];
    for (let at = 0; at < triangles.length; at += 9) {
      const au = (triangles[at + u]! - low[u]) / cell;
      const bu = (triangles[at + 3 + u]! - low[u]) / cell;
      const cu = (triangles[at + 6 + u]! - low[u]) / cell;
      const [fromU, toU] = [Math.max(0, Math.ceil(Math.min(au, bu, cu) - 0.5)), Math.min(wide - 1, Math.floor(Math.max(au, bu, cu) - 0.5))];
      if (fromU > toU) continue;
      const av = (triangles[at + v]! - low[v]) / cell;
      const bv = (triangles[at + 3 + v]! - low[v]) / cell;
      const cv = (triangles[at + 6 + v]! - low[v]) / cell;
      const [fromV, toV] = [Math.max(0, Math.ceil(Math.min(av, bv, cv) - 0.5)), Math.min(tall - 1, Math.floor(Math.max(av, bv, cv) - 0.5))];
      const area = (bu - au) * (cv - av) - (cu - au) * (bv - av);
      if (fromV > toV || Math.abs(area) < 1e-9) continue;
      const [a, b, c] = [triangles[at + axis]!, triangles[at + 3 + axis]!, triangles[at + 6 + axis]!];
      for (let row = fromV; row <= toV; row += 1) {
        for (let column = fromU; column <= toU; column += 1) {
          const [pu, pv] = [column + 0.5 + NUDGE - au, row + 0.5 + NUDGE * 2 - av];
          const toB = (pu * (cv - av) - (cu - au) * pv) / area;
          const toC = ((bu - au) * pv - pu * (bv - av)) / area;
          if (toB < 0 || toC < 0 || toB + toC > 1) continue;
          const key = row * wide + column;
          earlier.push(latest[key]!);
          latest[key] = heights.push((a + (b - a) * toB + (c - a) * toC - low[axis]) / cell) - 1;
          turns.push(area > 0 ? -1 : 1);
        }
      }
    }
    latest.forEach((last, key) => {
      if (last < 0) return;
      const crossings: number[] = [];
      let sum = 0;
      for (let i = last; i >= 0; i = earlier[i]!) {
        crossings.push(i);
        sum += turns[i]!;
      }
      if (sum !== 0) return;
      crossings.sort((a, b) => heights[a]! - heights[b]!);
      const base = (key % wide) * strides[u] + Math.floor(key / wide) * strides[v];
      let depth = 0;
      for (let i = 0; i < crossings.length - 1; i += 1) {
        depth += turns[crossings[i]!]!;
        if (depth <= 0) continue;
        const end = Math.min(size[axis] - 1, Math.floor(heights[crossings[i + 1]!]! - 0.5));
        for (let step = Math.max(0, Math.ceil(heights[crossings[i]!]! - 0.5)); step <= end; step += 1) votes[base + step * strides[axis]]! += 1;
      }
    });
  }
  return votes.map((count) => (count > 1 ? 1 : 0));
}

const steps = Int8Array.from(outwards.flatMap(({ step }) => step));
const aways = Float64Array.from(outwards, ({ away }) => away);

export function depthAt({ size: [wide, tall, deep], cell }: Grid, isFull: Uint8Array, [x, y, z]: Point): number {
  for (let at = 0; at < aways.length; at += 1) {
    const i = x + steps[at * 3]!;
    const j = y + steps[at * 3 + 1]!;
    const k = z + steps[at * 3 + 2]!;
    if (i < 0 || j < 0 || k < 0 || i >= wide || j >= tall || k >= deep) continue;
    if (!isFull[i + wide * (j + tall * k)]) return (aways[at]! - 0.5) * cell;
  }
  return LOOKS_AROUND * cell;
}
