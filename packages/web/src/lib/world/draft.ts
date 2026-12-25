const PLANE = 1e-6;
const LOPSIDED = 0.5;
const across: number[] = [];

export type Half = "left" | "right" | "cut" | "whole";

export class Draft {
  readonly points: number[] = [];
  readonly normals: number[] = [];
  readonly corners: number[] = [];
  readonly ends: number[] = [];
  pointCount = 0;
  faceCount = 0;
  hasNormals = false;
  dyes: readonly number[] | null = null;
  #cornerCount = 0;

  clear(hasNormals = false): this {
    this.pointCount = 0;
    this.faceCount = 0;
    this.#cornerCount = 0;
    this.hasNormals = hasNormals;
    this.dyes = null;
    return this;
  }

  point(x: number, y: number, z: number): number {
    const at = this.pointCount * 3;
    this.points[at] = x;
    this.points[at + 1] = y;
    this.points[at + 2] = z;
    this.pointCount += 1;
    return this.pointCount - 1;
  }

  isSamePoint(a: number, b: number): boolean {
    return [0, 1, 2].every((axis) => Math.abs(this.points[a * 3 + axis]! - this.points[b * 3 + axis]!) < PLANE);
  }

  normal(point: number, x: number, y: number, z: number): void {
    const at = point * 3;
    this.normals[at] = x;
    this.normals[at + 1] = y;
    this.normals[at + 2] = z;
  }

  corner(point: number): void {
    this.corners[this.#cornerCount] = point;
    this.#cornerCount += 1;
  }

  close(): void {
    this.ends[this.faceCount] = this.#cornerCount;
    this.faceCount += 1;
  }

  triangle(a: number, b: number, c: number): void {
    this.corner(a);
    this.corner(b);
    this.corner(c);
    this.close();
  }

  quad(a: number, b: number, c: number, d: number): void {
    this.corner(a);
    this.corner(b);
    this.corner(c);
    this.corner(d);
    this.close();
  }

  fan(first: number, count: number, isReversed: boolean): void {
    for (let i = 0; i < count; i += 1) this.corner(first + (isReversed ? count - 1 - i : i));
    this.close();
  }

  halve(world: readonly number[], skins: unknown[] | null): Half {
    const { points, corners, ends } = this;
    let low = Infinity;
    let high = -Infinity;
    for (let point = 0; point < this.pointCount; point += 1) {
      const x = world[0]! * points[point * 3]! + world[4]! * points[point * 3 + 1]! + world[8]! * points[point * 3 + 2]! + world[12]!;
      across[point] = x;
      if (x < low) low = x;
      if (x > high) high = x;
    }
    if (high < PLANE) return low < -PLANE ? "right" : "whole";
    if (low > -PLANE) return "left";
    if (Math.abs(low + high) > LOPSIDED * (high - low)) return high > -low ? "left" : "right";
    if (this.hasNormals) return "whole";
    for (let face = 0, i = 0; face < this.faceCount; face += 1) {
      let isLeft = false;
      let isRight = false;
      for (; i < ends[face]!; i += 1) {
        isLeft ||= across[corners[i]!]! > PLANE;
        isRight ||= across[corners[i]!]! < -PLANE;
      }
      if (isLeft && isRight) return "whole";
    }
    let [faceCount, cornerCount] = [0, 0];
    for (let face = 0, start = 0; face < this.faceCount; face += 1) {
      const end = ends[face]!;
      let isLeft = false;
      for (let i = start; i < end; i += 1) isLeft ||= across[corners[i]!]! > PLANE;
      if (isLeft) {
        for (let i = start; i < end; i += 1) corners[cornerCount++] = corners[i]!;
        if (skins) skins[faceCount] = skins[face];
        ends[faceCount++] = cornerCount;
      }
      start = end;
    }
    this.faceCount = faceCount;
    this.#cornerCount = cornerCount;
    return "cut";
  }

  faceOutward([ox, oy, oz]: readonly [number, number, number] = [0, 0, 0]): void {
    const { points, corners, ends } = this;
    let volume = 0;
    for (let face = 0, start = 0; face < this.faceCount; face += 1) {
      const end = ends[face]!;
      const a = corners[start]! * 3;
      const ax = points[a]! - ox;
      const ay = points[a + 1]! - oy;
      const az = points[a + 2]! - oz;
      for (let k = start + 2; k < end; k += 1) {
        const b = corners[k - 1]! * 3;
        const c = corners[k]! * 3;
        const bx = points[b]! - ox;
        const by = points[b + 1]! - oy;
        const bz = points[b + 2]! - oz;
        const cx = points[c]! - ox;
        const cy = points[c + 1]! - oy;
        const cz = points[c + 2]! - oz;
        volume += ax * (by * cz - bz * cy) + ay * (bz * cx - bx * cz) + az * (bx * cy - by * cx);
      }
      start = end;
    }
    if (volume >= 0) return;
    for (let face = 0, start = 0; face < this.faceCount; face += 1) {
      const end = ends[face]!;
      for (let i = start, j = end - 1; i < j; i += 1, j -= 1) {
        const swapped = corners[i]!;
        corners[i] = corners[j]!;
        corners[j] = swapped;
      }
      start = end;
    }
  }
}
