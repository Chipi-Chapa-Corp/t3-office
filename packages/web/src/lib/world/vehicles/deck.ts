import type { Spot } from "../townPlan.ts";

const CELL = 0.05;
const BRIDGED = 3;
const FOOT = 2;
const LEDGE = 0.3;
const MARGIN = BRIDGED + FOOT;
const PASSES = 3;

type Grid = Float32Array<ArrayBuffer>;

export class Deck {
  readonly #columns: number;
  readonly #rows: number;
  readonly #side: number;
  readonly #ahead: number;
  readonly #heights: Grid;

  constructor(parts: readonly Float32Array[]) {
    let [side0, side1, ahead0, ahead1] = [Infinity, -Infinity, Infinity, -Infinity];
    for (const triangles of parts) for (let i = 0; i < triangles.length; i += 3) {
      side0 = Math.min(side0, triangles[i]!);
      side1 = Math.max(side1, triangles[i]!);
      ahead0 = Math.min(ahead0, triangles[i + 2]!);
      ahead1 = Math.max(ahead1, triangles[i + 2]!);
    }
    this.#side = side0 - MARGIN * CELL;
    this.#ahead = ahead0 - MARGIN * CELL;
    this.#columns = Math.ceil((side1 - side0) / CELL) + MARGIN * 2;
    this.#rows = Math.ceil((ahead1 - ahead0) / CELL) + MARGIN * 2;
    const seen: Grid = new Float32Array(this.#columns * this.#rows);
    for (const triangles of parts) for (let i = 0; i < triangles.length; i += 9) this.#cover(seen, triangles, i);
    const closed = this.#spread(this.#spread(seen, BRIDGED, Math.max), BRIDGED, Math.min);
    const nearby = this.#spread(closed, FOOT, Math.max);
    this.#heights = closed.map((height, i) => (nearby[i]! - height > LEDGE ? nearby[i]! : height));
  }

  heightAt(ahead: number, side: number): number {
    const [column, row] = [this.#columnOf(side), this.#rowOf(ahead)];
    const [left, back] = [Math.floor(column), Math.floor(row)];
    let [height, share] = [0, 0];
    for (const [i, k] of [[0, 0], [1, 0], [0, 1], [1, 1]] as const) {
      const above = this.#at(left + i, back + k);
      const weight = above > 0 ? Math.abs(1 - i - (column - left)) * Math.abs(1 - k - (row - back)) : 0;
      height += above * weight;
      share += weight;
    }
    return this.#at(Math.round(column), Math.round(row)) > 0 ? height / share : 0;
  }

  clear(from: Spot, level: number, radius: number): Spot {
    let [toAhead, toSide] = from;
    const reach = Math.ceil(radius / CELL);
    for (let pass = 0; pass < PASSES; pass += 1) {
      const [column, row] = [Math.round(this.#columnOf(toSide)), Math.round(this.#rowOf(toAhead))];
      let [least, outAhead, outSide] = [radius, 0, 0];
      for (let k = -reach; k <= reach; k += 1) for (let i = -reach; i <= reach; i += 1) {
        if (this.#at(column + i, row + k) <= level) continue;
        const [byAhead, bySide] = [toAhead - (this.#ahead + (row + k + 0.5) * CELL), toSide - (this.#side + (column + i + 0.5) * CELL)];
        const away = Math.hypot(byAhead, bySide);
        if (away < least) [least, outAhead, outSide] = [away, byAhead, bySide];
      }
      if (least === radius || least === 0) break;
      toAhead += (outAhead / least) * (radius - least);
      toSide += (outSide / least) * (radius - least);
    }
    return toAhead === from[0] && toSide === from[1] ? from : [toAhead, toSide];
  }

  #columnOf(side: number): number {
    return (side - this.#side) / CELL - 0.5;
  }

  #rowOf(ahead: number): number {
    return (ahead - this.#ahead) / CELL - 0.5;
  }

  #at(column: number, row: number): number {
    return column < 0 || row < 0 || column >= this.#columns || row >= this.#rows ? 0 : this.#heights[row * this.#columns + column]!;
  }

  #cover(heights: Grid, corners: Float32Array, i: number): void {
    const [ax, ay, az] = [corners[i]!, corners[i + 1]!, corners[i + 2]!];
    const [bx, by, bz] = [corners[i + 3]!, corners[i + 4]!, corners[i + 5]!];
    const [cx, cy, cz] = [corners[i + 6]!, corners[i + 7]!, corners[i + 8]!];
    const area = (bx - ax) * (cz - az) - (cx - ax) * (bz - az);
    if (area === 0) return;
    const [left, right] = [Math.ceil(this.#columnOf(Math.min(ax, bx, cx))), Math.floor(this.#columnOf(Math.max(ax, bx, cx)))];
    const [back, front] = [Math.ceil(this.#rowOf(Math.min(az, bz, cz))), Math.floor(this.#rowOf(Math.max(az, bz, cz)))];
    for (let row = back; row <= front; row += 1) for (let column = left; column <= right; column += 1) {
      const [x, z] = [this.#side + (column + 0.5) * CELL, this.#ahead + (row + 0.5) * CELL];
      const b = ((x - ax) * (cz - az) - (cx - ax) * (z - az)) / area;
      const c = ((bx - ax) * (z - az) - (x - ax) * (bz - az)) / area;
      if (b < 0 || c < 0 || b + c > 1) continue;
      const cell = row * this.#columns + column;
      heights[cell] = Math.max(heights[cell]!, ay + (by - ay) * b + (cy - ay) * c);
    }
  }

  #spread(from: Grid, reach: number, pick: (a: number, b: number) => number): Grid {
    return this.#spreadAlong(this.#spreadAlong(from, reach, 1, this.#columns, pick), reach, this.#columns, this.#rows, pick);
  }

  #spreadAlong(from: Grid, reach: number, stride: number, count: number, pick: (a: number, b: number) => number): Grid {
    return from.map((height, cell) => {
      const at = Math.floor(cell / stride) % count;
      let best = height;
      for (let step = Math.max(-reach, -at); step <= Math.min(reach, count - 1 - at); step += 1) best = pick(best, from[cell + step * stride]!);
      return best;
    });
  }
}
