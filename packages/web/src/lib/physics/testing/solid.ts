export type Point = readonly [x: number, y: number, z: number];

export interface Grid {
  readonly low: Point;
  readonly size: Point;
  readonly cell: number;
}

const AXES = [0, 1, 2] as const;
const FAR = 1e6;
const NUDGE = 1e-5;

export function gridAround(triangles: Float32Array, cell: number, margin: number): Grid {
  const [low, high] = [[FAR, FAR, FAR], [-FAR, -FAR, -FAR]];
  triangles.forEach((value, i) => {
    low[i % 3] = Math.min(low[i % 3]!, value);
    high[i % 3] = Math.max(high[i % 3]!, value);
  });
  const from = low.map((value) => value - margin) as unknown as Point;
  return { low: from, cell, size: AXES.map((axis) => Math.ceil((high[axis]! + margin - from[axis]) / cell)) as unknown as Point };
}

export function centreOf({ low, size, cell }: Grid, index: number): Point {
  const x = index % size[0];
  const y = Math.floor(index / size[0]) % size[1];
  const z = Math.floor(index / (size[0] * size[1]));
  return [low[0] + (x + 0.5) * cell, low[1] + (y + 0.5) * cell, low[2] + (z + 0.5) * cell];
}

export interface Window {
  readonly grid: Grid;
  readonly from: Point;
}

export function windowOn({ low, size, cell }: Grid, from: Point, to: Point): Window | null {
  const start = AXES.map((axis) => Math.max(0, from[axis])) as unknown as Point;
  const wide = AXES.map((axis) => Math.min(size[axis] - 1, to[axis]) - start[axis] + 1) as unknown as Point;
  return wide.some((length) => length < 1) ? null : { from: start, grid: { low: AXES.map((axis) => low[axis] + start[axis] * cell) as unknown as Point, size: wide, cell } };
}

export function windowAround(grid: Grid, points: Float32Array): Window | null {
  const [from, to] = [[FAR, FAR, FAR], [-FAR, -FAR, -FAR]];
  for (let i = 0; i < points.length; i += 1) {
    const axis = (i % 3) as 0 | 1 | 2;
    const at = (points[i]! - grid.low[axis]) / grid.cell;
    if (at < from[axis]!) from[axis] = at;
    if (at > to[axis]!) to[axis] = at;
  }
  return windowOn(grid, from.map((value) => Math.floor(value) - 1) as unknown as Point, to.map((value) => Math.ceil(value) + 1) as unknown as Point);
}

export function spotOf({ size }: Grid, index: number): Point {
  return [index % size[0], Math.floor(index / size[0]) % size[1], Math.floor(index / (size[0] * size[1]))];
}

export function indexOf({ size }: Grid, [x, y, z]: Point, from: Point = [0, 0, 0]): number {
  return x + from[0] + size[0] * (y + from[1] + size[1] * (z + from[2]));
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

export function depthsOf({ size, cell }: Grid, isFull: Uint8Array): Float32Array {
  const squares = Float32Array.from(isFull, (full) => (full ? FAR : 0));
  const strides = [1, size[0], size[0] * size[1]] as const;
  for (const axis of AXES) {
    const [u, v] = [(axis + 1) % 3, (axis + 2) % 3] as [0 | 1 | 2, 0 | 1 | 2];
    const length = size[axis];
    const [line, hulls, bounds] = [new Float64Array(length), new Int32Array(length), new Float64Array(length + 1)];
    for (let i = 0; i < size[u] * size[v]; i += 1) {
      const base = (i % size[u]) * strides[u] + Math.floor(i / size[u]) * strides[v];
      let isEmpty = true;
      for (let q = 0; q < length; q += 1) if ((line[q] = squares[base + q * strides[axis]]!) > 0) isEmpty = false;
      if (isEmpty) continue;
      let top = 0;
      hulls[0] = 0;
      [bounds[0], bounds[1]] = [-Infinity, Infinity];
      for (let q = 1; q < length; q += 1) {
        const meet = () => (line[q]! + q * q - line[hulls[top]!]! - hulls[top]! ** 2) / (2 * (q - hulls[top]!));
        let from = meet();
        while (from <= bounds[top]!) {
          top -= 1;
          from = meet();
        }
        top += 1;
        hulls[top] = q;
        [bounds[top], bounds[top + 1]] = [from, Infinity];
      }
      for (let q = 0, hull = 0; q < length; q += 1) {
        while (bounds[hull + 1]! < q) hull += 1;
        squares[base + q * strides[axis]] = (q - hulls[hull]!) ** 2 + line[hulls[hull]!]!;
      }
    }
  }
  return squares.map((square) => (square > 0 ? (Math.sqrt(square) - 0.5) * cell : 0));
}
