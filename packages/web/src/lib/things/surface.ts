import * as THREE from "three";
import { isPassable } from "../physics/passable.ts";

const CELL = 0.12;
const NOTHING: readonly number[] = [];

const cellOf = (value: number) => Math.floor(value / CELL);
const corners = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()] as const;
const matrix = new THREE.Matrix4();
const sphere = new THREE.Sphere();
const ray = new THREE.Ray();
const met = new THREE.Vector3();

export class Relief {
  readonly #triangles: readonly number[];
  readonly #direction: THREE.Vector3;
  readonly #nearest: readonly number[];
  readonly #furthest: readonly number[];
  readonly #left: number;
  readonly #right: number;
  readonly #bottom: number;
  readonly #rows: number;
  readonly #cells: number[][] = [];
  readonly #sorted = new Set<number[]>();

  constructor(triangles: readonly number[], direction: THREE.Vector3, { min, max }: THREE.Box3) {
    this.#triangles = triangles;
    this.#direction = direction.clone();
    const middle = this.#across((min.x + max.x) / 2, (min.z + max.z) / 2);
    const reach = Math.hypot(max.x - min.x, max.z - min.z) / 2;
    this.#left = cellOf(middle - reach);
    this.#right = cellOf(middle + reach);
    this.#bottom = cellOf(min.y);
    this.#rows = cellOf(max.y) - this.#bottom + 1;
    const [nearest, furthest]: [number[], number[]] = [[], []];
    for (let i = 0; i < triangles.length; i += 9) {
      const [ax, ay, az, bx, by, bz, cx, cy, cz] = [triangles[i]!, triangles[i + 1]!, triangles[i + 2]!, triangles[i + 3]!, triangles[i + 4]!, triangles[i + 5]!, triangles[i + 6]!, triangles[i + 7]!, triangles[i + 8]!];
      const [a, b, c] = [this.#across(ax, az), this.#across(bx, bz), this.#across(cx, cz)];
      const [awayA, awayB, awayC] = [ax * direction.x + az * direction.z, bx * direction.x + bz * direction.z, cx * direction.x + cz * direction.z];
      nearest.push(Math.min(awayA, awayB, awayC));
      furthest.push(Math.max(awayA, awayB, awayC));
      const lastColumn = Math.min(this.#right, cellOf(Math.max(a, b, c)));
      const lastRow = Math.min(this.#bottom + this.#rows - 1, cellOf(Math.max(ay, by, cy)));
      for (let column = Math.max(this.#left, cellOf(Math.min(a, b, c))); column <= lastColumn; column += 1) {
        for (let row = Math.max(this.#bottom, cellOf(Math.min(ay, by, cy))); row <= lastRow; row += 1) (this.#cells[this.#cellAt(column, row)] ??= []).push(i);
      }
    }
    this.#nearest = nearest;
    this.#furthest = furthest;
  }

  distanceFrom(from: THREE.Vector3, limit = Infinity): number {
    ray.set(from, this.#direction);
    const start = from.x * this.#direction.x + from.z * this.#direction.z;
    let nearest = limit;
    for (const i of this.#trianglesAt(cellOf(this.#across(from.x, from.z)), cellOf(from.y))) {
      if (this.#nearest[i / 9]! - start >= nearest) break;
      if (this.#furthest[i / 9]! < start) continue;
      corners.forEach((corner, k) => corner.fromArray(this.#triangles, i + k * 3));
      if (ray.intersectTriangle(...corners, false, met)) nearest = Math.min(nearest, met.distanceTo(from));
    }
    return nearest;
  }

  #trianglesAt(column: number, row: number): readonly number[] {
    const isInside = column >= this.#left && column <= this.#right && row >= this.#bottom && row < this.#bottom + this.#rows;
    const cell = isInside && this.#cells[this.#cellAt(column, row)];
    if (!cell) return NOTHING;
    if (!this.#sorted.has(cell)) {
      cell.sort((a, b) => this.#nearest[a / 9]! - this.#nearest[b / 9]!);
      this.#sorted.add(cell);
    }
    return cell;
  }

  #cellAt(column: number, row: number): number {
    return (column - this.#left) * this.#rows + row - this.#bottom;
  }

  #across(x: number, z: number): number {
    return x * this.#direction.z - z * this.#direction.x;
  }
}

export class Surface {
  readonly #triangles: number[] = [];
  readonly #around: THREE.Box3;

  constructor(roots: readonly THREE.Object3D[], around: THREE.Box3) {
    this.#around = around;
    for (const root of roots) {
      root.traverseVisible((object) => {
        if (!(object instanceof THREE.Mesh) || object instanceof THREE.InstancedMesh || isPassable(object)) return;
        if (object instanceof THREE.BatchedMesh) this.#addBatch(object);
        else this.#addMesh(object);
      });
    }
  }

  facing(direction: THREE.Vector3): Relief {
    return new Relief(this.#triangles, direction, this.#around);
  }

  #addMesh({ geometry, matrixWorld }: THREE.Mesh): void {
    if (!geometry.boundingSphere) geometry.computeBoundingSphere();
    if (!sphere.copy(geometry.boundingSphere!).applyMatrix4(matrixWorld).intersectsBox(this.#around)) return;
    this.#add(geometry, matrixWorld, 0, (geometry.index ?? geometry.getAttribute("position")).count);
  }

  #addBatch(batch: THREE.BatchedMesh): void {
    for (let i = 0; i < batch.instanceCount; i += 1) {
      if (!batch.getVisibleAt(i)) continue;
      const geometryId = batch.getGeometryIdAt(i);
      batch.getMatrixAt(i, matrix).premultiply(batch.matrixWorld);
      if (!batch.getBoundingSphereAt(geometryId, sphere)!.applyMatrix4(matrix).intersectsBox(this.#around)) continue;
      const { start, count } = batch.getGeometryRangeAt(geometryId)!;
      this.#add(batch.geometry, matrix, start, count);
    }
  }

  #add({ index, attributes: { position } }: THREE.BufferGeometry, place: THREE.Matrix4, start: number, count: number): void {
    const { min, max } = this.#around;
    for (let i = start; i < start + count; i += 3) {
      corners.forEach((corner, k) => corner.fromBufferAttribute(position!, index ? index.getX(i + k) : i + k).applyMatrix4(place));
      const [a, b, c] = corners;
      if (Math.max(a.x, b.x, c.x) < min.x || Math.min(a.x, b.x, c.x) > max.x) continue;
      if (Math.max(a.y, b.y, c.y) < min.y || Math.min(a.y, b.y, c.y) > max.y) continue;
      if (Math.max(a.z, b.z, c.z) < min.z || Math.min(a.z, b.z, c.z) > max.z) continue;
      this.#triangles.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
    }
  }
}
