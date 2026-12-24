import * as THREE from "three";
import { isPassable } from "../physics/passable.ts";
import { KitMesh } from "../world/kitMesh.ts";

export const CELL = 0.0125;
export const PACKED = 1 / 32767;
const COLUMNS = 176;
const ROWS = 120;
const RUN = 64 * 3;
const RUNS_AT_ONCE = 32;
const PARTS_AT_ONCE = 24;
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
  readonly furthest: number;
}

let [first, last] = [0, 0];

function clip(value: number, slope: number): void {
  if (slope > 0) first = Math.max(first, Math.ceil(-value / slope));
  else if (slope < 0) last = Math.min(last, Math.floor(-value / slope));
  else if (value < 0) last = -1;
}

const isInside = (column: number, row: number) => column >= 0 && column < COLUMNS && row >= 0 && row < ROWS;

export class Relief {
  readonly #ahead = new Float32Array(COLUMNS * ROWS).fill(Infinity);
  readonly #behind = new Float32Array(COLUMNS * ROWS).fill(-Infinity);
  readonly #nearest = new Float32Array(COLUMNS).fill(Infinity);
  furthestBehind = -Infinity;

  *draw(parts: readonly Part[], view: View): Generator<null, this> {
    for (const [i, part] of parts.entries()) {
      if (i % PARTS_AT_ONCE === PARTS_AT_ONCE - 1) yield null;
      this.#draw(part, view);
    }
    return this;
  }

  ahead(column: number, row: number): number {
    return isInside(column, row) ? this.#ahead[row * COLUMNS + column]! : Infinity;
  }

  behind(column: number, row: number): number {
    return isInside(column, row) ? this.#behind[row * COLUMNS + column]! : -Infinity;
  }

  nearestAhead(firstColumn: number, lastColumn: number): number {
    let nearest = Infinity;
    for (let column = Math.max(0, firstColumn); column <= Math.min(COLUMNS - 1, lastColumn); column += 1) nearest = Math.min(nearest, this.#nearest[column]!);
    return nearest;
  }

  #draw({ geometry: { index, attributes }, place: { elements: m }, start, count }: Part, { toward: { x: tx, z: tz }, from, front, furthest }: View): void {
    const { array, itemSize, normalized } = attributes.position!;
    const corners = index?.array;
    const unit = normalized ? PACKED : 1;
    const grain = unit / CELL;
    const [ax, ay, az] = [(m[0]! * tz - m[2]! * tx) * grain, (m[4]! * tz - m[6]! * tx) * grain, (m[8]! * tz - m[10]! * tx) * grain];
    const [ux, uy, uz] = [m[1]! * grain, m[5]! * grain, m[9]! * grain];
    const [dx, dy, dz] = [(m[0]! * tx + m[2]! * tz) * unit, (m[4]! * tx + m[6]! * tz) * unit, (m[8]! * tx + m[10]! * tz) * unit];
    const across = ((m[12]! - from.x) * tz - (m[14]! - from.z) * tx) / CELL + MIDDLE;
    const up = (m[13]! - from.y) / CELL;
    const away = m[12]! * tx + m[14]! * tz;
    for (let at = start; at < start + count; at += 3) {
      const i = (corners ? corners[at]! : at) * itemSize;
      const j = (corners ? corners[at + 1]! : at + 1) * itemSize;
      const k = (corners ? corners[at + 2]! : at + 2) * itemSize;
      const ci = ax * array[i]! + ay * array[i + 1]! + az * array[i + 2]! + across;
      const cj = ax * array[j]! + ay * array[j + 1]! + az * array[j + 2]! + across;
      const ck = ax * array[k]! + ay * array[k + 1]! + az * array[k + 2]! + across;
      const firstColumn = Math.max(0, Math.round(Math.min(ci, cj, ck)));
      const lastColumn = Math.min(COLUMNS - 1, Math.round(Math.max(ci, cj, ck)));
      if (firstColumn > lastColumn) continue;
      const ri = ux * array[i]! + uy * array[i + 1]! + uz * array[i + 2]! + up;
      const rj = ux * array[j]! + uy * array[j + 1]! + uz * array[j + 2]! + up;
      const rk = ux * array[k]! + uy * array[k + 1]! + uz * array[k + 2]! + up;
      const firstRow = Math.max(0, Math.round(Math.min(ri, rj, rk)));
      const lastRow = Math.min(ROWS - 1, Math.round(Math.max(ri, rj, rk)));
      const area = (cj - ci) * (rk - ri) - (ck - ci) * (rj - ri);
      if (firstRow > lastRow || area === 0) continue;
      const di = dx * array[i]! + dy * array[i + 1]! + dz * array[i + 2]! + away;
      const dj = dx * array[j]! + dy * array[j + 1]! + dz * array[j + 2]! + away;
      const dk = dx * array[k]! + dy * array[k + 1]! + dz * array[k + 2]! + away;
      const least = Math.min(di, dj, dk);
      const most = Math.max(di, dj, dk);
      if (least > furthest) continue;
      const vAcross = (rk - ri) / area;
      const vUp = (ci - ck) / area;
      const wAcross = (ri - rj) / area;
      const wUp = (cj - ci) / area;
      const vFrom = (Math.abs(vAcross) + Math.abs(vUp)) / 2 - ci * vAcross - ri * vUp;
      const wFrom = (Math.abs(wAcross) + Math.abs(wUp)) / 2 - ci * wAcross - ri * wUp;
      const uFrom = 1 + (Math.abs(vAcross + wAcross) + Math.abs(vUp + wUp)) / 2 + ci * (vAcross + wAcross) + ri * (vUp + wUp);
      const slope = vAcross * (dj - di) + wAcross * (dk - di);
      const rise = vUp * (dj - di) + wUp * (dk - di);
      for (let row = firstRow; row <= lastRow; row += 1) {
        first = firstColumn;
        last = lastColumn;
        clip(vFrom + vUp * row, vAcross);
        clip(wFrom + wUp * row, wAcross);
        clip(uFrom - (vUp + wUp) * row, -vAcross - wAcross);
        const start = di + (row - ri) * rise - ci * slope;
        for (let column = first; column <= last; column += 1) {
          const depth = Math.max(least, Math.min(most, start + column * slope));
          const cell = row * COLUMNS + column;
          if (depth < front) {
            if (depth > this.#behind[cell]!) this.#behind[cell] = depth;
            if (depth > this.furthestBehind) this.furthestBehind = depth;
          } else if (depth < this.#ahead[cell]!) {
            this.#ahead[cell] = depth;
            if (depth < this.#nearest[column]!) this.#nearest[column] = depth;
          }
        }
      }
    }
  }
}

const sphere = new THREE.Sphere();
const runs = new WeakMap<THREE.BufferGeometry, readonly THREE.Sphere[]>();

function* runsOf(geometry: THREE.BufferGeometry): Generator<null, readonly THREE.Sphere[]> {
  const known = runs.get(geometry);
  if (known) return known;
  const { index, attributes } = geometry;
  const { array, itemSize, normalized, count: corners } = attributes.position!;
  const unit = normalized ? PACKED : 1;
  const count = index?.count ?? corners;
  const spheres: THREE.Sphere[] = [];
  for (let run = 0; run * RUN < count; run += 1) {
    if (run % RUNS_AT_ONCE === RUNS_AT_ONCE - 1) yield null;
    const [low, high] = [new THREE.Vector3(Infinity, Infinity, Infinity), new THREE.Vector3(-Infinity, -Infinity, -Infinity)];
    for (let at = run * RUN; at < Math.min(count, (run + 1) * RUN); at += 1) {
      const i = (index ? index.array[at]! : at) * itemSize;
      const x = array[i]! * unit;
      const y = array[i + 1]! * unit;
      const z = array[i + 2]! * unit;
      if (x < low.x) low.x = x;
      if (y < low.y) low.y = y;
      if (z < low.z) low.z = z;
      if (x > high.x) high.x = x;
      if (y > high.y) high.y = y;
      if (z > high.z) high.z = z;
    }
    spheres.push(new THREE.Sphere(low.clone().add(high).divideScalar(2), low.distanceTo(high) / 2));
  }
  runs.set(geometry, spheres);
  return spheres;
}

function placesOf(mesh: THREE.Mesh): readonly THREE.Matrix4[] {
  if (!(mesh instanceof THREE.InstancedMesh)) return [mesh.matrixWorld];
  return Array.from({ length: mesh.count }, (_, i) => {
    const place = new THREE.Matrix4();
    mesh.getMatrixAt(i, place);
    return place.premultiply(mesh.matrixWorld);
  });
}

export class Surface {
  readonly #parts: Part[] = [];
  readonly #meshes: Pick<Part, "geometry" | "place">[] = [];
  readonly #around: THREE.Box3;

  constructor(roots: readonly THREE.Object3D[], around: THREE.Box3, ignored: ReadonlySet<number>) {
    this.#around = around;
    for (const root of roots) {
      root.traverseVisible((object) => {
        if (object instanceof KitMesh) this.#addKit(object, around, ignored);
        else if (object instanceof THREE.Mesh) this.#addMesh(object, around);
      });
    }
  }

  *cut(): Generator<null, void> {
    for (const { geometry, place } of this.#meshes) {
      const { count } = geometry.index ?? geometry.getAttribute("position");
      for (const [run, bounds] of (yield* runsOf(geometry)).entries()) {
        if (sphere.copy(bounds).applyMatrix4(place).intersectsBox(this.#around)) this.#parts.push({ geometry, place, start: run * RUN, count: Math.min(RUN, count - run * RUN) });
      }
    }
  }

  facing(view: View): Generator<null, Relief> {
    return new Relief().draw(this.#parts, view);
  }

  #addMesh(mesh: THREE.Mesh, around: THREE.Box3): void {
    if (isPassable(mesh)) return;
    const { geometry } = mesh;
    if (!geometry.boundingSphere) geometry.computeBoundingSphere();
    for (const place of placesOf(mesh)) {
      if (sphere.copy(geometry.boundingSphere!).applyMatrix4(place).intersectsBox(around)) this.#meshes.push({ geometry, place });
    }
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
