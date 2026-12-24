import * as THREE from "three";
import { BLOCK_Y, GROUND_Y } from "../levels.ts";
import { boundsOf, overlaps, padded, type Quad, toLocalSpot, toWorldSpot } from "../plan.ts";
import { SHOP } from "../shopPlan.ts";
import { cutHole, type Edge, SURFACE_PARTS, type SurfaceVertices } from "../surfaceCut.ts";
import { type Cellar, STAIRS } from "./cellarPlan.ts";

const REACH = 7;
const ABOVE_STREET = 0.4;
export const LAWN_OVER_FLOOR = STAIRS.depth - (BLOCK_Y - GROUND_Y);
const SPARE = 1.5;

type Point = readonly [number, number];
type Part = keyof SurfaceVertices;
const PARTS = Object.keys(SURFACE_PARTS) as Part[];

function hullOf(points: readonly Point[]): Point[] {
  const sorted = [...points].sort(([ax, ay], [bx, by]) => ax - bx || ay - by);
  const half = (along: readonly Point[]) => {
    const line: Point[] = [];
    for (const point of along) {
      const isRightTurn = () => {
        const [[ax, ay], [bx, by]] = line.slice(-2) as [Point, Point];
        return (bx - ax) * (point[1] - ay) - (by - ay) * (point[0] - ax) <= 0;
      };
      while (line.length > 1 && isRightTurn()) line.pop();
      line.push(point);
    }
    return line.slice(0, -1);
  };
  return [...half(sorted), ...half(sorted.toReversed())];
}

export function holeOver(cellar: Cellar, eye: THREE.Vector3, share: number): Edge[] {
  const { halfWidth, back } = cellar;
  const { front } = SHOP;
  const { across, out } = toLocalSpot(cellar, eye.x, eye.z);
  const rise = Math.max(eye.y - cellar.y, STAIRS.depth + ABOVE_STREET);
  const toFloor = 1 - LAWN_OVER_FLOOR / rise;
  const rim = [[-halfWidth, front], [halfWidth, front], [halfWidth, back], [-halfWidth, back]] as const;
  const seen = rim.map(([x, z]): Point => [across + (x - across) * toFloor, out + (z - out) * toFloor]);
  const middle = (front + back) / 2;
  const hull = hullOf([...rim, ...seen]).map(([x, z]) => toWorldSpot(cellar, x * share, middle + (z - middle) * share));
  return hull.map(({ x, z }, i) => {
    const next = hull[(i + 1) % hull.length]!;
    const length = Math.hypot(next.x - x, next.z - z);
    const [awayX, awayZ] = [(next.z - z) / length, (x - next.x) / length];
    return [awayX, awayZ, awayX * x + awayZ * z];
  });
}

class Patch {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry>;
  readonly #ground: THREE.Mesh;
  readonly #rest: number;
  readonly #whole: SurfaceVertices;
  readonly #index: number[];

  constructor(ground: THREE.Mesh, area: Quad) {
    this.#ground = ground;
    const { geometry } = ground;
    const position = geometry.getAttribute("position");
    const index = geometry.getIndex()!;
    const [rest, near]: [number[], number[]] = [[], []];
    for (let i = 0; i < index.count; i += 3) {
      const triangle = [0, 1, 2].map((corner) => index.getX(i + corner));
      const [xs, zs] = [triangle.map((corner) => position.getX(corner)), triangle.map((corner) => position.getZ(corner))];
      const isNear = overlaps(area, { x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs) });
      (isNear ? near : rest).push(...triangle);
    }
    index.array.set([...rest, ...near]);
    index.needsUpdate = true;
    this.#rest = rest.length;
    this.#whole = { position: [], normal: [], tone: [], local: [] };
    for (const part of PARTS) {
      const { array, itemSize } = geometry.getAttribute(part);
      for (const corner of near) this.#whole[part].push(...array.subarray(corner * itemSize, (corner + 1) * itemSize));
    }
    this.#index = near.map((_, i) => i);
    this.mesh = new THREE.Mesh(this.#makeRoom(near.length), ground.material);
    this.mesh.renderOrder = ground.renderOrder;
    this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
    this.mesh.userData.sharedMaterial = true;
  }

  open(hole: readonly Edge[]): void {
    const vertices = { position: [...this.#whole.position], normal: [...this.#whole.normal], tone: [...this.#whole.tone], local: [...this.#whole.local] };
    const index = cutHole(vertices, this.#index, hole);
    const count = Math.max(vertices.position.length / 3, index.length);
    if (count > this.mesh.geometry.getAttribute("position").count) {
      this.mesh.geometry.dispose();
      this.mesh.geometry = this.#makeRoom(count);
    }
    const { geometry } = this.mesh;
    for (const part of PARTS) {
      const attribute = geometry.getAttribute(part);
      attribute.array.set(vertices[part]);
      attribute.needsUpdate = true;
    }
    geometry.getIndex()!.array.set(index);
    geometry.getIndex()!.needsUpdate = true;
    geometry.setDrawRange(0, index.length);
    this.mesh.visible = true;
    this.#ground.geometry.setDrawRange(0, this.#rest);
  }

  shut(): void {
    this.mesh.visible = false;
    this.#ground.geometry.setDrawRange(0, Infinity);
  }

  #makeRoom(count: number): THREE.BufferGeometry {
    const room = Math.ceil(count * SPARE);
    const geometry = new THREE.BufferGeometry();
    for (const part of PARTS) geometry.setAttribute(part, new THREE.BufferAttribute(new Float32Array(room * SURFACE_PARTS[part]), SURFACE_PARTS[part]).setUsage(THREE.DynamicDrawUsage));
    return geometry.setIndex(new THREE.BufferAttribute(new Uint16Array(room), 1).setUsage(THREE.DynamicDrawUsage));
  }
}

export class CellarLid {
  readonly root = new THREE.Group();
  readonly #cellar: Cellar;
  readonly #grounds: readonly THREE.Mesh[];
  readonly #seenFrom = new THREE.Vector3();
  #share = 0;
  #hole: readonly Edge[] | null = null;
  #patches: readonly Patch[] = [];

  constructor(cellar: Cellar, grounds: readonly THREE.Mesh[]) {
    this.#cellar = cellar;
    this.#grounds = grounds;
  }

  get hole(): readonly Edge[] | null {
    return this.#hole;
  }

  lift(eye: THREE.Vector3, share: number): void {
    if (share === this.#share && (share === 0 || eye.equals(this.#seenFrom))) return;
    this.#share = share;
    this.#seenFrom.copy(eye);
    if (this.#patches.length === 0) this.#loosen();
    this.#hole = share > 0 ? holeOver(this.#cellar, eye, share) : null;
    for (const patch of this.#patches) {
      if (this.#hole) patch.open(this.#hole);
      else patch.shut();
    }
  }

  dispose(): void {
    for (const { mesh } of this.#patches) mesh.geometry.dispose();
  }

  #loosen(): void {
    const { halfWidth, back } = this.#cellar;
    const area = padded(boundsOf(this.#cellar, [-halfWidth, halfWidth], [back, SHOP.front]), REACH);
    this.#patches = this.#grounds.map((ground) => new Patch(ground, area));
    this.root.add(...this.#patches.map(({ mesh }) => mesh));
    this.root.updateMatrixWorld(true);
  }
}
