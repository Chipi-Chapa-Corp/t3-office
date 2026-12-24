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

const NEARLY_LEVEL = 1e-9;
const HAIR = 1e-6;

interface CellRange {
  readonly col0: number;
  readonly col1: number;
  readonly row0: number;
  readonly row1: number;
}

interface Edge {
  readonly x: number;
  readonly z: number;
  readonly from: number;
  readonly to: number;
}

function edgesOf(polygon: Polygon, half: number): Edge[] {
  return polygon.map((a, i) => {
    const b = polygon[(i + 1) % polygon.length]!;
    const [x, z] = [b[2] - a[2], a[0] - b[0]];
    const reach = (Math.abs(x) + Math.abs(z)) * half;
    const along = polygon.map((point) => point[0] * x + point[2] * z);
    return { x, z, from: Math.min(...along) - reach, to: Math.max(...along) + reach };
  });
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
    this.floor = new Float32Array(this.cols * this.rows);
    for (let index = 0; index < this.floor.length; index += 1) this.floor[index] = floorYAt(this.x(index), this.z(index));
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

  #cellsUnder(polygon: Polygon): CellRange {
    const xs = polygon.map((point) => point[0]);
    const zs = polygon.map((point) => point[2]);
    return {
      col0: Math.max(0, Math.floor((Math.min(...xs) - this.minX) / this.cell)),
      col1: Math.min(this.cols - 1, Math.floor((Math.max(...xs) - this.minX) / this.cell)),
      row0: Math.max(0, Math.floor((Math.min(...zs) - this.minZ) / this.cell)),
      row1: Math.min(this.rows - 1, Math.floor((Math.max(...zs) - this.minZ) / this.cell)),
    };
  }

  #visitCells(polygon: Polygon, half: number, visit: (index: number, x: number, z: number) => void): void {
    const { col0, col1, row0, row1 } = this.#cellsUnder(polygon);
    const edges = edgesOf(polygon, half);
    for (let row = row0; row <= row1; row += 1) {
      const start = row * this.cols;
      const z = this.z(start);
      let [from, to, sureFrom, sureTo] = [col0, col1, col0, col1];
      for (const edge of edges) {
        const [low, high] = [edge.from - z * edge.z, edge.to - z * edge.z];
        if (Math.abs(edge.x) < NEARLY_LEVEL) {
          if (low > HAIR || high < -HAIR) to = -1;
          if (low > -HAIR || high < HAIR) sureTo = -1;
          continue;
        }
        const [left, right] = edge.x > 0 ? [low / edge.x, high / edge.x] : [high / edge.x, low / edge.x];
        const [first, last] = [(left - this.minX) / this.cell - 0.5, (right - this.minX) / this.cell - 0.5];
        from = Math.max(from, Math.floor(first));
        to = Math.min(to, Math.ceil(last));
        sureFrom = Math.max(sureFrom, Math.ceil(first) + 1);
        sureTo = Math.min(sureTo, Math.floor(last) - 1);
      }
      for (let col = from; col <= to; col += 1) {
        const x = this.x(start + col);
        if ((col >= sureFrom && col <= sureTo) || overlapsSquare(polygon, x, z, half)) visit(start + col, x, z);
      }
    }
  }

  #visitHeights([a, b, c]: Triangle, polygon: Polygon, half: number, visit: (index: number, lowest: number, highest: number) => void): void {
    const normalX = (b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1]);
    const normalY = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]);
    const normalZ = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    if (Math.abs(normalX) + Math.abs(normalZ) > Math.abs(normalY)) {
      return this.#visitCells(polygon, half, (index, x, z) => {
        let part = clip(polygon, 0, x - half, true);
        part = clip(part, 0, x + half, false);
        part = clip(part, 2, z - half, true);
        part = clip(part, 2, z + half, false);
        if (part.length === 0) return;
        const inside = part.map((point) => point[1]);
        visit(index, Math.min(...inside), Math.max(...inside));
      });
    }
    const heights = polygon.map((point) => point[1]);
    const [lowest, highest] = [Math.min(...heights), Math.max(...heights)];
    const spread = ((Math.abs(normalX) + Math.abs(normalZ)) / Math.abs(normalY)) * half;
    this.#visitCells(polygon, half, (index, x, z) => {
      const height = a[1] - (normalX * (x - a[0]) + normalZ * (z - a[2])) / normalY;
      visit(index, Math.max(lowest, height - spread), Math.min(highest, height + spread));
    });
  }

  addTriangles(positions: ArrayLike<number>, index: ArrayLike<number> | null, owner: number): void {
    const cornerAt = (i: number) => (index ? index[i]! : i) * 3;
    const corner = (at: number): Point => [positions[at]!, positions[at + 1]!, positions[at + 2]!];
    const count = index ? index.length : positions.length / 3;
    for (let i = 0; i + 2 < count; i += 3) {
      const [a, b, c] = [cornerAt(i), cornerAt(i + 1), cornerAt(i + 2)];
      const lowest = Math.min(positions[a + 1]!, positions[b + 1]!, positions[c + 1]!);
      if (lowest > this.#highestReach) continue;
      const [ax, bx, cx, az, bz, cz] = [positions[a]!, positions[b]!, positions[c]!, positions[a + 2]!, positions[b + 2]!, positions[c + 2]!];
      const col0 = Math.max(0, Math.floor((Math.min(ax, bx, cx) - this.minX) / this.cell));
      const col1 = Math.min(this.cols - 1, Math.floor((Math.max(ax, bx, cx) - this.minX) / this.cell));
      const row0 = Math.max(0, Math.floor((Math.min(az, bz, cz) - this.minZ) / this.cell));
      const row1 = Math.min(this.rows - 1, Math.floor((Math.max(az, bz, cz) - this.minZ) / this.cell));
      let lowestFloor = Infinity;
      let highestFloor = -Infinity;
      for (let row = row0; row <= row1; row += 1) {
        for (let cell = row * this.cols + col0; cell <= row * this.cols + col1; cell += 1) {
          const floor = this.floor[cell]!;
          if (floor < lowestFloor) lowestFloor = floor;
          if (floor > highestFloor) highestFloor = floor;
        }
      }
      if (lowest > highestFloor + this.ceiling) continue;
      const triangle: Triangle = [corner(a), corner(b), corner(c)];
      if (lowest < highestFloor + BODY_SLAB.from) this.#standOn(triangle, owner);
      const highest = Math.max(positions[a + 1]!, positions[b + 1]!, positions[c + 1]!);
      if (highest < lowestFloor + BODY_SLAB.from) continue;
      this.#block(triangle, lowestFloor + BODY_SLAB.from, highestFloor + this.ceiling, owner);
    }
  }

  #standOn(triangle: Triangle, owner: number): void {
    this.#visitHeights(triangle, triangle, 0, (index, _, surface) => {
      if (surface >= this.floor[index]! + BODY_SLAB.from || surface <= this.underfoot[index]!) return;
      this.underfoot[index] = surface;
      this.underfootOwner[index] = owner;
    });
  }

  #block(triangle: Triangle, from: number, to: number, owner: number): void {
    const isWithin = triangle.every((point) => point[1] >= from && point[1] <= to);
    const polygon = isWithin ? triangle : clip(clip(triangle, 1, from, true), 1, to, false);
    if (polygon.length === 0) return;
    this.#visitHeights(triangle, polygon, this.cell / 2, (index, low, high) => {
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
    return Float32Array.from(squared, (value) => Math.sqrt(value) * this.cell);
  }
}
