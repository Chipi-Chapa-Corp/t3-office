import { BODY_SLAB } from "@t3-office/protocol";

export type Point = readonly [x: number, y: number, z: number];
const NEARLY_LEVEL = 1e-9;
const HAIR = 1e-6;
const PATCH = 4;
const MOST_CORNERS = 16;

class Outline {
  count = 0;
  readonly x = new Float64Array(MOST_CORNERS);
  readonly y = new Float64Array(MOST_CORNERS);
  readonly z = new Float64Array(MOST_CORNERS);

  clear(): void {
    this.count = 0;
  }

  add(x: number, y: number, z: number): void {
    const at = this.count;
    this.x[at] = x;
    this.y[at] = y;
    this.z[at] = z;
    this.count = at + 1;
  }

  clipTo(clipped: Outline, along: "x" | "y" | "z", limit: number, keepsAbove: boolean): void {
    clipped.count = 0;
    const { x, y, z, count } = this;
    const way = this[along];
    for (let i = 0; i < count; i += 1) {
      const next = i + 1 === count ? 0 : i + 1;
      const [a, b] = [way[i]!, way[next]!];
      const isInsideA = keepsAbove ? a >= limit : a <= limit;
      const isInsideB = keepsAbove ? b >= limit : b <= limit;
      if (isInsideA) clipped.add(x[i]!, y[i]!, z[i]!);
      if (isInsideA === isInsideB) continue;
      const share = (limit - a) / (b - a);
      clipped.add(x[i]! + (x[next]! - x[i]!) * share, y[i]! + (y[next]! - y[i]!) * share, z[i]! + (z[next]! - z[i]!) * share);
    }
  }
}

function leastOf(values: Float64Array, count: number): number {
  let least = Infinity;
  for (let i = 0; i < count; i += 1) if (values[i]! < least) least = values[i]!;
  return least;
}

function mostOf(values: Float64Array, count: number): number {
  let most = -Infinity;
  for (let i = 0; i < count; i += 1) if (values[i]! > most) most = values[i]!;
  return most;
}

const triangle = new Outline();
const lower = new Outline();
const slab = new Outline();
const pieces = [new Outline(), new Outline(), new Outline(), new Outline()] as const;
const edgeX = new Float64Array(MOST_CORNERS);
const edgeZ = new Float64Array(MOST_CORNERS);
const edgeFrom = new Float64Array(MOST_CORNERS);
const edgeTo = new Float64Array(MOST_CORNERS);

function overlapsSquare({ x: xs, z: zs, count }: Outline, x: number, z: number, half: number): boolean {
  for (let i = 0; i < count; i += 1) {
    const [normalX, normalZ] = [edgeX[i]!, edgeZ[i]!];
    const reach = (Math.abs(normalX) + Math.abs(normalZ)) * half;
    let min = Infinity;
    let max = -Infinity;
    for (let k = 0; k < count; k += 1) {
      const along = (xs[k]! - x) * normalX + (zs[k]! - z) * normalZ;
      if (along < min) min = along;
      if (along > max) max = along;
    }
    if (min > reach || max < -reach) return false;
  }
  return true;
}

function measureEdges({ x, z, count }: Outline, half: number): void {
  for (let i = 0; i < count; i += 1) {
    const next = i + 1 === count ? 0 : i + 1;
    const normalX = z[next]! - z[i]!;
    const normalZ = x[i]! - x[next]!;
    const reach = (Math.abs(normalX) + Math.abs(normalZ)) * half;
    let min = Infinity;
    let max = -Infinity;
    for (let k = 0; k < count; k += 1) {
      const along = x[k]! * normalX + z[k]! * normalZ;
      if (along < min) min = along;
      if (along > max) max = along;
    }
    edgeX[i] = normalX;
    edgeZ[i] = normalZ;
    edgeFrom[i] = min - reach;
    edgeTo[i] = max + reach;
  }
}

export class HeightGrid {
  readonly cols: number;
  readonly rows: number;
  readonly top: Float32Array;
  readonly bottom: Float32Array;
  readonly owner: Int32Array;
  readonly floor: Float32Array;
  readonly underfoot: Float32Array;
  readonly underfootOwner: Int32Array;
  readonly #highestReach: number;

  constructor(
    readonly minX: number,
    readonly minZ: number,
    maxX: number,
    maxZ: number,
    readonly cell: number,
    floorYAt: (x: number, z: number) => number,
    readonly ceiling: number = BODY_SLAB.to,
  ) {
    this.cols = Math.ceil((maxX - minX) / cell);
    this.rows = Math.ceil((maxZ - minZ) / cell);
    this.top = new Float32Array(this.cols * this.rows).fill(-Infinity);
    this.bottom = new Float32Array(this.cols * this.rows).fill(Infinity);
    this.owner = new Int32Array(this.cols * this.rows).fill(-1);
    this.underfoot = new Float32Array(this.cols * this.rows).fill(-Infinity);
    this.underfootOwner = new Int32Array(this.cols * this.rows).fill(-1);
    this.floor = new Float32Array(this.cols * this.rows).fill(NaN);
    this.#layFloor(floorYAt);
    this.#highestReach = this.floor.reduce((highest, floor) => Math.max(highest, floor), -Infinity) + ceiling;
  }

  #layFloor(floorYAt: (x: number, z: number) => number): void {
    const { floor, cols, rows } = this;
    const know = (index: number): number => {
      if (Number.isNaN(floor[index]!)) floor[index] = floorYAt(this.x(index), this.z(index));
      return floor[index]!;
    };
    const lay = (row: number, col: number, size: number): void => {
      const lastRow = Math.min(rows - 1, row + size);
      const lastCol = Math.min(cols - 1, col + size);
      const height = know(row * cols + col);
      const isLevel = know(row * cols + lastCol) === height && know(lastRow * cols + col) === height && know(lastRow * cols + lastCol) === height;
      if (isLevel) {
        for (let y = row; y <= lastRow; y += 1) {
          for (let index = y * cols + col; index <= y * cols + lastCol; index += 1) if (Number.isNaN(floor[index]!)) floor[index] = height;
        }
        return;
      }
      if (size === 1) return;
      const half = size / 2;
      for (let y = row; y <= Math.min(rows - 1, row + half); y += half) for (let x = col; x <= Math.min(cols - 1, col + half); x += half) lay(y, x, half);
    };
    for (let row = 0; row < rows; row += PATCH) for (let col = 0; col < cols; col += PATCH) lay(row, col, PATCH);
  }

  x(index: number): number {
    return this.minX + ((index % this.cols) + 0.5) * this.cell;
  }

  z(index: number): number {
    return this.minZ + (Math.floor(index / this.cols) + 0.5) * this.cell;
  }

  indexAt(x: number, z: number): number {
    const col = Math.floor((x - this.minX) / this.cell);
    const row = Math.floor((z - this.minZ) / this.cell);
    return col < 0 || row < 0 || col >= this.cols || row >= this.rows ? -1 : row * this.cols + col;
  }

  #visitCells(outline: Outline, half: number, visit: (index: number, x: number, z: number) => void): void {
    const { minX, minZ, cell, cols } = this;
    const { x: xs, z: zs, count } = outline;
    const col0 = Math.max(0, Math.floor((leastOf(xs, count) - minX) / cell));
    const col1 = Math.min(cols - 1, Math.floor((mostOf(xs, count) - minX) / cell));
    const row0 = Math.max(0, Math.floor((leastOf(zs, count) - minZ) / cell));
    const row1 = Math.min(this.rows - 1, Math.floor((mostOf(zs, count) - minZ) / cell));
    measureEdges(outline, half);
    for (let row = row0; row <= row1; row += 1) {
      const start = row * cols;
      const z = minZ + (row + 0.5) * cell;
      let from = col0;
      let to = col1;
      let sureFrom = col0;
      let sureTo = col1;
      for (let i = 0; i < count; i += 1) {
        const x = edgeX[i]!;
        const low = edgeFrom[i]! - z * edgeZ[i]!;
        const high = edgeTo[i]! - z * edgeZ[i]!;
        if (Math.abs(x) < NEARLY_LEVEL) {
          if (low > HAIR || high < -HAIR) to = -1;
          if (low > -HAIR || high < HAIR) sureTo = -1;
          continue;
        }
        const first = ((x > 0 ? low : high) / x - minX) / cell - 0.5;
        const last = ((x > 0 ? high : low) / x - minX) / cell - 0.5;
        from = Math.max(from, Math.floor(first));
        to = Math.min(to, Math.ceil(last));
        sureFrom = Math.max(sureFrom, Math.ceil(first) + 1);
        sureTo = Math.min(sureTo, Math.floor(last) - 1);
      }
      for (let col = from; col <= to; col += 1) {
        const x = minX + (col + 0.5) * cell;
        if ((col >= sureFrom && col <= sureTo) || overlapsSquare(outline, x, z, half)) visit(start + col, x, z);
      }
    }
  }

  #visitHeights(outline: Outline, half: number, visit: (index: number, lowest: number, highest: number) => void): void {
    const { x: xs, y: ys, z: zs } = triangle;
    const [ax, ay, az] = [xs[0]!, ys[0]!, zs[0]!];
    const [ux, uy, uz] = [xs[1]! - ax, ys[1]! - ay, zs[1]! - az];
    const [vx, vy, vz] = [xs[2]! - ax, ys[2]! - ay, zs[2]! - az];
    const normalX = uy * vz - uz * vy;
    const normalY = uz * vx - ux * vz;
    const normalZ = ux * vy - uy * vx;
    const lowest = leastOf(outline.y, outline.count);
    const highest = mostOf(outline.y, outline.count);
    if (Math.abs(normalX) + Math.abs(normalZ) > Math.abs(normalY)) {
      const [one, two, three, four] = pieces;
      this.#visitCells(outline, half, (index, x, z) => {
        outline.clipTo(one, "x", x - half, true);
        one.clipTo(two, "x", x + half, false);
        two.clipTo(three, "z", z - half, true);
        three.clipTo(four, "z", z + half, false);
        if (four.count > 0) visit(index, leastOf(four.y, four.count), mostOf(four.y, four.count));
      });
      return;
    }
    const spread = ((Math.abs(normalX) + Math.abs(normalZ)) / Math.abs(normalY)) * half;
    this.#visitCells(outline, half, (index, x, z) => {
      const height = ay - (normalX * (x - ax) + normalZ * (z - az)) / normalY;
      visit(index, Math.max(lowest, height - spread), Math.min(highest, height + spread));
    });
  }

  addTriangles(positions: ArrayLike<number>, index: ArrayLike<number> | null, owner: number): void {
    const { minX, minZ, cell, cols, floor: floors, top, bottom, underfoot } = this;
    const count = index ? index.length : positions.length / 3;
    const { x: xs, y: ys, z: zs } = triangle;
    triangle.count = 3;
    for (let i = 0; i + 2 < count; i += 3) {
      for (let corner = 0; corner < 3; corner += 1) {
        const at = (index ? index[i + corner]! : i + corner) * 3;
        xs[corner] = positions[at]!;
        ys[corner] = positions[at + 1]!;
        zs[corner] = positions[at + 2]!;
      }
      const lowest = Math.min(ys[0]!, ys[1]!, ys[2]!);
      const highest = Math.max(ys[0]!, ys[1]!, ys[2]!);
      if (lowest > this.#highestReach) continue;
      const col0 = Math.max(0, Math.floor((Math.min(xs[0]!, xs[1]!, xs[2]!) - minX) / cell));
      const col1 = Math.min(cols - 1, Math.floor((Math.max(xs[0]!, xs[1]!, xs[2]!) - minX) / cell));
      const row0 = Math.max(0, Math.floor((Math.min(zs[0]!, zs[1]!, zs[2]!) - minZ) / cell));
      const row1 = Math.min(this.rows - 1, Math.floor((Math.max(zs[0]!, zs[1]!, zs[2]!) - minZ) / cell));
      let lowestFloor = Infinity;
      let highestFloor = -Infinity;
      let isUnderOthers = true;
      let isWithinOthers = true;
      for (let row = row0; row <= row1; row += 1) {
        for (let at = row * cols + col0; at <= row * cols + col1; at += 1) {
          const floor = floors[at]!;
          if (floor < lowestFloor) lowestFloor = floor;
          if (floor > highestFloor) highestFloor = floor;
          isUnderOthers &&= underfoot[at]! >= highest;
          isWithinOthers &&= top[at]! >= highest && bottom[at]! <= lowest;
        }
      }
      if (lowest > highestFloor + this.ceiling) continue;
      if (!isUnderOthers && lowest < highestFloor + BODY_SLAB.from) this.#standOn(owner);
      if (isWithinOthers || highest < lowestFloor + BODY_SLAB.from) continue;
      this.#block(lowest, highest, lowestFloor + BODY_SLAB.from, highestFloor + this.ceiling, owner);
    }
  }

  #standOn(owner: number): void {
    this.#visitHeights(triangle, 0, (index, _, surface) => {
      if (surface >= this.floor[index]! + BODY_SLAB.from || surface <= this.underfoot[index]!) return;
      this.underfoot[index] = surface;
      this.underfootOwner[index] = owner;
    });
  }

  #block(lowest: number, highest: number, from: number, to: number, owner: number): void {
    let outline = triangle;
    if (lowest < from || highest > to) {
      triangle.clipTo(lower, "y", from, true);
      lower.clipTo(slab, "y", to, false);
      outline = slab;
    }
    if (outline.count === 0) return;
    this.#visitHeights(outline, this.cell / 2, (index, low, high) => {
      const floor = this.floor[index]!;
      if (high < floor + BODY_SLAB.from || low > floor + this.ceiling) return;
      this.bottom[index] = Math.min(this.bottom[index]!, low);
      if (this.top[index]! >= high) return;
      this.top[index] = high;
      this.owner[index] = owner;
    });
  }

  distanceTo(isTarget: (index: number) => boolean): Float32Array {
    const size = Math.max(this.cols, this.rows);
    const squared = new Float64Array(this.cols * this.rows);
    for (let i = 0; i < squared.length; i += 1) squared[i] = isTarget(i) ? 0 : 1e12;
    const line = new Float64Array(size);
    const apex = new Int32Array(size);
    const border = new Float64Array(size + 1);
    const transform = (offset: number, stride: number, length: number) => {
      for (let i = 0; i < length; i += 1) line[i] = squared[offset + i * stride]!;
      let last = 0;
      apex[0] = 0;
      border[0] = -Infinity;
      border[1] = Infinity;
      for (let q = 1; q < length; q += 1) {
        const crossing = (p: number) => (line[q]! + q * q - line[p]! - p * p) / (2 * q - 2 * p);
        let at = crossing(apex[last]!);
        while (at <= border[last]!) {
          last -= 1;
          at = crossing(apex[last]!);
        }
        last += 1;
        apex[last] = q;
        border[last] = at;
        border[last + 1] = Infinity;
      }
      let segment = 0;
      for (let q = 0; q < length; q += 1) {
        while (border[segment + 1]! < q) segment += 1;
        const p = apex[segment]!;
        squared[offset + q * stride] = (q - p) * (q - p) + line[p]!;
      }
    };
    for (let col = 0; col < this.cols; col += 1) transform(col, this.cols, this.rows);
    for (let row = 0; row < this.rows; row += 1) transform(row * this.cols, 1, this.cols);
    const distance = new Float32Array(squared.length);
    for (let i = 0; i < distance.length; i += 1) distance[i] = Math.sqrt(squared[i]!) * this.cell;
    return distance;
  }
}
