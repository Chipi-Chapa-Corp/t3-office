import { BODY_SLAB } from "@t3-office/protocol";

export type Point = readonly [x: number, y: number, z: number];
type Polygon = readonly Point[];
type Triangle = readonly [Point, Point, Point];

export function clip(polygon: Polygon, axis: 0 | 1 | 2, limit: number, keepsAbove: boolean): Polygon {
  const clipped: Point[] = [];
  for (let i = 0; i < polygon.length; i += 1) {
    const a = polygon[i]!;
    const b = polygon[(i + 1) % polygon.length]!;
    const isInsideA = keepsAbove ? a[axis] >= limit : a[axis] <= limit;
    const isInsideB = keepsAbove ? b[axis] >= limit : b[axis] <= limit;
    if (isInsideA) clipped.push(a);
    if (isInsideA !== isInsideB) {
      const share = (limit - a[axis]) / (b[axis] - a[axis]);
      clipped.push([a[0] + (b[0] - a[0]) * share, a[1] + (b[1] - a[1]) * share, a[2] + (b[2] - a[2]) * share]);
    }
  }
  return clipped;
}

function overlapsSquare(polygon: Polygon, x: number, z: number, half: number): boolean {
  for (let i = 0; i < polygon.length; i += 1) {
    const a = polygon[i]!;
    const b = polygon[(i + 1) % polygon.length]!;
    const normalX = b[2] - a[2];
    const normalZ = a[0] - b[0];
    const reach = (Math.abs(normalX) + Math.abs(normalZ)) * half;
    let min = Infinity;
    let max = -Infinity;
    for (const point of polygon) {
      const along = (point[0] - x) * normalX + (point[2] - z) * normalZ;
      min = Math.min(min, along);
      max = Math.max(max, along);
    }
    if (min > reach || max < -reach) return false;
  }
  return true;
}

type HeightRange = readonly [lowest: number, highest: number];

function heightRangeOver(triangle: Triangle, polygon: Polygon, half: number): (x: number, z: number) => HeightRange | null {
  const [a, b, c] = triangle;
  const normalX = (b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1]);
  const normalY = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]);
  const normalZ = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  const heights = polygon.map((point) => point[1]);
  const lowest = Math.min(...heights);
  const highest = Math.max(...heights);
  if (Math.abs(normalX) + Math.abs(normalZ) > Math.abs(normalY)) {
    return (x, z) => {
      let part = clip(polygon, 0, x - half, true);
      part = clip(part, 0, x + half, false);
      part = clip(part, 2, z - half, true);
      part = clip(part, 2, z + half, false);
      if (part.length === 0) return null;
      const inside = part.map((point) => point[1]);
      return [Math.min(...inside), Math.max(...inside)];
    };
  }
  const spread = ((Math.abs(normalX) + Math.abs(normalZ)) / Math.abs(normalY)) * half;
  return (x, z) => {
    if (!overlapsSquare(polygon, x, z, half)) return null;
    const height = a[1] - (normalX * (x - a[0]) + normalZ * (z - a[2])) / normalY;
    return [Math.max(lowest, height - spread), Math.min(highest, height + spread)];
  };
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
    this.floor = Float32Array.from(this.owner, (_, index) => floorYAt(this.x(index), this.z(index)));
    this.#highestReach = this.floor.reduce((highest, floor) => Math.max(highest, floor), -Infinity) + ceiling;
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

  cellsUnder(polygon: Polygon): number[] {
    const xs = polygon.map((point) => point[0]);
    const zs = polygon.map((point) => point[2]);
    const col0 = Math.max(0, Math.floor((Math.min(...xs) - this.minX) / this.cell));
    const col1 = Math.min(this.cols - 1, Math.floor((Math.max(...xs) - this.minX) / this.cell));
    const row0 = Math.max(0, Math.floor((Math.min(...zs) - this.minZ) / this.cell));
    const row1 = Math.min(this.rows - 1, Math.floor((Math.max(...zs) - this.minZ) / this.cell));
    const cells: number[] = [];
    for (let row = row0; row <= row1; row += 1) {
      for (let col = col0; col <= col1; col += 1) cells.push(row * this.cols + col);
    }
    return cells;
  }

  addTriangle(triangle: Triangle, owner: number): void {
    if (Math.min(triangle[0][1], triangle[1][1], triangle[2][1]) > this.#highestReach) return;
    let lowestFloor = Infinity;
    let highestFloor = -Infinity;
    const surfaceAt = heightRangeOver(triangle, triangle, 0);
    for (const index of this.cellsUnder(triangle)) {
      const floor = this.floor[index]!;
      lowestFloor = Math.min(lowestFloor, floor);
      highestFloor = Math.max(highestFloor, floor);
      const surface = surfaceAt(this.x(index), this.z(index));
      if (!surface || surface[1] >= floor + BODY_SLAB.from || surface[1] <= this.underfoot[index]!) continue;
      this.underfoot[index] = surface[1];
      this.underfootOwner[index] = owner;
    }
    let polygon = clip(triangle, 1, lowestFloor + BODY_SLAB.from, true);
    polygon = clip(polygon, 1, highestFloor + this.ceiling, false);
    if (polygon.length === 0) return;
    const heightRange = heightRangeOver(triangle, polygon, this.cell / 2);
    for (const index of this.cellsUnder(polygon)) {
      const range = heightRange(this.x(index), this.z(index));
      const floor = this.floor[index]!;
      if (!range || range[1] < floor + BODY_SLAB.from || range[0] > floor + this.ceiling) continue;
      this.bottom[index] = Math.min(this.bottom[index]!, range[0]);
      if (this.top[index]! >= range[1]) continue;
      this.top[index] = range[1];
      this.owner[index] = owner;
    }
  }

  addTriangles(positions: ArrayLike<number>, index: ArrayLike<number> | null, owner: number): void {
    const corner = (i: number) => {
      const at = (index ? index[i]! : i) * 3;
      return [positions[at]!, positions[at + 1]!, positions[at + 2]!] as const;
    };
    const count = index ? index.length : positions.length / 3;
    for (let i = 0; i + 2 < count; i += 3) {
      this.addTriangle([corner(i), corner(i + 1), corner(i + 2)], owner);
    }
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
    return Float32Array.from(squared, (value) => Math.sqrt(value) * this.cell);
  }
}
