export const BODY_SLAB = { from: 0.14, to: 1.9 } as const;

type Polygon = ReadonlyArray<readonly [x: number, y: number, z: number]>;

function clipAtHeight(polygon: Polygon, height: number, keepsAbove: boolean): Polygon {
  const clipped: Array<readonly [number, number, number]> = [];
  for (let i = 0; i < polygon.length; i += 1) {
    const a = polygon[i]!;
    const b = polygon[(i + 1) % polygon.length]!;
    const isInsideA = keepsAbove ? a[1] >= height : a[1] <= height;
    const isInsideB = keepsAbove ? b[1] >= height : b[1] <= height;
    if (isInsideA) clipped.push(a);
    if (isInsideA !== isInsideB) {
      const share = (height - a[1]) / (b[1] - a[1]);
      clipped.push([a[0] + (b[0] - a[0]) * share, height, a[2] + (b[2] - a[2]) * share]);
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

export class HeightGrid {
  readonly cols: number;
  readonly rows: number;
  readonly top: Float32Array;
  readonly owner: Int32Array;

  constructor(
    readonly minX: number,
    readonly minZ: number,
    maxX: number,
    maxZ: number,
    readonly cell: number,
  ) {
    this.cols = Math.ceil((maxX - minX) / cell);
    this.rows = Math.ceil((maxZ - minZ) / cell);
    this.top = new Float32Array(this.cols * this.rows).fill(-Infinity);
    this.owner = new Int32Array(this.cols * this.rows).fill(-1);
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

  addTriangle(triangle: Polygon, floorY: number, owner: number): void {
    const ys = triangle.map((point) => point[1] - floorY);
    if (Math.max(...ys) < BODY_SLAB.from || Math.min(...ys) > BODY_SLAB.to) return;
    let polygon = clipAtHeight(triangle, floorY + BODY_SLAB.from, true);
    polygon = clipAtHeight(polygon, floorY + BODY_SLAB.to, false);
    if (polygon.length === 0) return;
    const xs = polygon.map((point) => point[0]);
    const zs = polygon.map((point) => point[2]);
    const height = Math.max(...ys);
    const col0 = Math.max(0, Math.floor((Math.min(...xs) - this.minX) / this.cell));
    const col1 = Math.min(this.cols - 1, Math.floor((Math.max(...xs) - this.minX) / this.cell));
    const row0 = Math.max(0, Math.floor((Math.min(...zs) - this.minZ) / this.cell));
    const row1 = Math.min(this.rows - 1, Math.floor((Math.max(...zs) - this.minZ) / this.cell));
    for (let row = row0; row <= row1; row += 1) {
      for (let col = col0; col <= col1; col += 1) {
        const index = row * this.cols + col;
        if (this.top[index]! >= height) continue;
        if (!overlapsSquare(polygon, this.x(index), this.z(index), this.cell / 2)) continue;
        this.top[index] = height;
        this.owner[index] = owner;
      }
    }
  }

  addTriangles(
    positions: ArrayLike<number>,
    index: ArrayLike<number> | null,
    floorYAt: (x: number, z: number) => number,
    owner: number,
  ): void {
    const corner = (i: number) => {
      const at = (index ? index[i]! : i) * 3;
      return [positions[at]!, positions[at + 1]!, positions[at + 2]!] as const;
    };
    const count = index ? index.length : positions.length / 3;
    for (let i = 0; i + 2 < count; i += 3) {
      const triangle = [corner(i), corner(i + 1), corner(i + 2)] as const;
      const [a, b, c] = triangle;
      this.addTriangle(triangle, floorYAt((a[0] + b[0] + c[0]) / 3, (a[2] + b[2] + c[2]) / 3), owner);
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
