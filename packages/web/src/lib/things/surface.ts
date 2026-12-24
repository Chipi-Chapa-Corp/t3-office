import * as THREE from "three";
import { isPassable } from "../physics/passable.ts";
import { KitMesh } from "../world/kitMesh.ts";

export const CELL = 0.025;
const COLUMNS = 176;
const ROWS = 60;
export const MIDDLE = COLUMNS / 2;

interface Part {
  readonly geometry: THREE.BufferGeometry;
  readonly place: THREE.Matrix4;
  readonly start: number;
  readonly count: number;
}

export interface View {
  readonly toward: THREE.Vector3;
  readonly from: THREE.Vector3;
  readonly front: number;
}

const isInside = (column: number, row: number) => column >= 0 && column < COLUMNS && row >= 0 && row < ROWS;

export class Relief {
  readonly #ahead = new Float32Array(COLUMNS * ROWS).fill(Infinity);
  readonly #behind = new Float32Array(COLUMNS * ROWS).fill(-Infinity);

  constructor(parts: readonly Part[], view: View) {
    for (const part of parts) this.#draw(part, view);
  }

  ahead(column: number, row: number): number {
    return isInside(column, row) ? this.#ahead[row * COLUMNS + column]! : Infinity;
  }

  behind(column: number, row: number): number {
    return isInside(column, row) ? this.#behind[row * COLUMNS + column]! : -Infinity;
  }

  #draw({ geometry: { index, attributes }, place: { elements: m }, start, count }: Part, { toward: { x: tx, z: tz }, from, front }: View): void {
    const position = attributes.position!;
    const [ax, ay, az] = [(m[0]! * tz - m[2]! * tx) / CELL, (m[4]! * tz - m[6]! * tx) / CELL, (m[8]! * tz - m[10]! * tx) / CELL];
    const [ux, uy, uz] = [m[1]! / CELL, m[5]! / CELL, m[9]! / CELL];
    const [dx, dy, dz] = [m[0]! * tx + m[2]! * tz, m[4]! * tx + m[6]! * tz, m[8]! * tx + m[10]! * tz];
    const across = ((m[12]! - from.x) * tz - (m[14]! - from.z) * tx) / CELL + MIDDLE;
    const up = (m[13]! - from.y) / CELL;
    const away = m[12]! * tx + m[14]! * tz;
    for (let at = start; at < start + count; at += 3) {
      const [i, j, k] = index ? [index.getX(at), index.getX(at + 1), index.getX(at + 2)] : [at, at + 1, at + 2];
      const [xi, yi, zi, xj, yj, zj, xk, yk, zk] = [position.getX(i), position.getY(i), position.getZ(i), position.getX(j), position.getY(j), position.getZ(j), position.getX(k), position.getY(k), position.getZ(k)];
      const [ci, cj, ck] = [ax * xi + ay * yi + az * zi + across, ax * xj + ay * yj + az * zj + across, ax * xk + ay * yk + az * zk + across];
      const firstColumn = Math.max(0, Math.ceil(Math.min(ci, cj, ck)));
      const lastColumn = Math.min(COLUMNS - 1, Math.floor(Math.max(ci, cj, ck)));
      if (firstColumn > lastColumn) continue;
      const [ri, rj, rk] = [ux * xi + uy * yi + uz * zi + up, ux * xj + uy * yj + uz * zj + up, ux * xk + uy * yk + uz * zk + up];
      const firstRow = Math.max(0, Math.ceil(Math.min(ri, rj, rk)));
      const lastRow = Math.min(ROWS - 1, Math.floor(Math.max(ri, rj, rk)));
      const area = (cj - ci) * (rk - ri) - (ck - ci) * (rj - ri);
      if (firstRow > lastRow || area === 0) continue;
      const [di, dj, dk] = [dx * xi + dy * yi + dz * zi + away, dx * xj + dy * yj + dz * zj + away, dx * xk + dy * yk + dz * zk + away];
      for (let row = firstRow; row <= lastRow; row += 1) {
        for (let column = firstColumn; column <= lastColumn; column += 1) {
          const v = ((column - ci) * (rk - ri) - (ck - ci) * (row - ri)) / area;
          const w = ((cj - ci) * (row - ri) - (column - ci) * (rj - ri)) / area;
          if (v < 0 || w < 0 || v + w > 1) continue;
          const depth = di + v * (dj - di) + w * (dk - di);
          const cell = row * COLUMNS + column;
          if (depth < front) this.#behind[cell] = Math.max(this.#behind[cell]!, depth);
          else this.#ahead[cell] = Math.min(this.#ahead[cell]!, depth);
        }
      }
    }
  }
}

const sphere = new THREE.Sphere();

export class Surface {
  readonly #parts: Part[] = [];

  constructor(roots: readonly THREE.Object3D[], around: THREE.Box3, ignored: ReadonlySet<number>) {
    for (const root of roots) {
      root.traverseVisible((object) => {
        if (object instanceof KitMesh) this.#addKit(object, around, ignored);
        else if (object instanceof THREE.Mesh) this.#addMesh(object, around);
      });
    }
  }

  facing(view: View): Relief {
    return new Relief(this.#parts, view);
  }

  #addMesh(mesh: THREE.Mesh, around: THREE.Box3): void {
    const { geometry, matrixWorld } = mesh;
    if (!geometry.boundingSphere) geometry.computeBoundingSphere();
    if (!sphere.copy(geometry.boundingSphere!).applyMatrix4(matrixWorld).intersectsBox(around) || isPassable(mesh)) return;
    this.#parts.push({ geometry, place: matrixWorld, start: 0, count: (geometry.index ?? geometry.getAttribute("position")).count });
  }

  #addKit(kit: KitMesh, around: THREE.Box3, ignored: ReadonlySet<number>): void {
    for (const instance of kit.instancesIn(around)) {
      const model = kit.getGeometryIdAt(instance);
      if (ignored.has(model)) continue;
      const { start, count } = kit.getGeometryRangeAt(model)!;
      this.#parts.push({ geometry: kit.geometry, place: kit.getMatrixAt(instance, new THREE.Matrix4()), start, count });
    }
  }
}
