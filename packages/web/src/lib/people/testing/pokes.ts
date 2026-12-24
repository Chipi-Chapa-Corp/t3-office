import * as THREE from "three";
import { type Look, encodeLook } from "@t3-office/protocol";
import { shapeBody } from "../anatomy.ts";
import { BONES, type Bone, FIGURE_UNIT, Form, type Sheet } from "../form.ts";
import { dressForm } from "../sew.ts";
import { BONE_FLOATS, type Skeleton, createSkeleton, writeBones } from "../skeleton.ts";

const TOUCHING = 0.0025;
const THIN = 0.03;
const BEHIND_THE_SPOT = 0.05;
const CELL = 0.05;
const CARRIED = 12;

export interface Fit {
  readonly cover: number;
  readonly openAir: number;
  readonly everyVertex: number;
}

const SNUG: Fit = { cover: 0.05, openAir: 0.25, everyVertex: 6 };
export const LOOSE: Fit = { cover: 0.15, openAir: 0.03, everyVertex: 2 };

export interface Poke {
  readonly depth: number;
  readonly inner: string;
  readonly outer: string;
  readonly at: readonly number[];
}

interface Part {
  readonly name: string;
  readonly position: Float32Array;
  readonly normal: Float32Array;
  readonly bones: Uint8Array;
  readonly index: ArrayLike<number>;
}

class PartsForm extends Form {
  readonly parts: Part[] = [];

  override sheet(sheet: Sheet): void {
    super.sheet(sheet);
    const alone = new Form(BONES);
    alone.sheet(sheet);
    const { position, normal, skin, index } = alone.build();
    this.parts.push({
      name: `${sheet.fabric ?? "cloth"} ${typeof sheet.color === "number" ? sheet.color.toString(16) : "painted"}`,
      position: Float32Array.from(position, (value) => (value / 32767) * FIGURE_UNIT),
      normal: Float32Array.from(normal, (value) => value / 127),
      bones: skin,
      index,
    });
  }
}

function pose({ position, normal, bones }: Part, matrices: Float32Array) {
  const [points, facings] = [new Float32Array(position.length), new Float32Array(normal.length)];
  for (let at = 0; at < position.length; at += 4) {
    const share = bones[at + 2]! / 255;
    for (let row = 0; row < 3; row += 1) {
      const [a, b] = [bones[at]! * 12 + row * 4, bones[at + 1]! * 12 + row * 4];
      const m = (column: number) => matrices[a + column]! * (1 - share) + matrices[b + column]! * share;
      points[at + row] = m(0) * position[at]! + m(1) * position[at + 1]! + m(2) * position[at + 2]! + m(3);
      facings[at + row] = m(0) * normal[at]! + m(1) * normal[at + 1]! + m(2) * normal[at + 2]!;
    }
  }
  return { points, facings };
}

const ray = new THREE.Ray();
const [a, b, c, hit, tip, low, high] = Array.from({ length: 7 }, () => new THREE.Vector3()) as [THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3];
const swept = new THREE.Box3();

class Cells {
  readonly #cells = new Map<number, number[]>();
  readonly #box = new THREE.Box3();

  constructor(
    readonly points: Float32Array,
    readonly index: ArrayLike<number>,
  ) {
    for (let triangle = 0; triangle < index.length; triangle += 3) {
      a.fromArray(points, index[triangle]! * 4);
      b.fromArray(points, index[triangle + 1]! * 4);
      c.fromArray(points, index[triangle + 2]! * 4);
      low.copy(a).min(b).min(c);
      high.copy(a).max(b).max(c);
      this.#box.expandByPoint(low).expandByPoint(high);
      low.divideScalar(CELL).floor();
      high.divideScalar(CELL).floor();
      for (let { x } = low; x <= high.x; x += 1)
        for (let { y } = low; y <= high.y; y += 1)
          for (let { z } = low; z <= high.z; z += 1) {
            const key = Cells.key(x, y, z);
            const cell = this.#cells.get(key);
            if (cell) cell.push(triangle);
            else this.#cells.set(key, [triangle]);
          }
    }
  }

  static key(x: number, y: number, z: number): number {
    return (x + 512) * 1048576 + (y + 512) * 1024 + (z + 512);
  }

  hits(origin: THREE.Vector3, direction: THREE.Vector3, reach: number, onlyFacing = false): number {
    ray.set(origin, direction);
    const to = tip.copy(origin).addScaledVector(direction, reach);
    if (!this.#box.intersectsBox(swept.makeEmpty().expandByPoint(origin).expandByPoint(to))) return Infinity;
    let nearest = Infinity;
    const steps = Math.ceil((reach / CELL) * 2);
    let last = -1;
    for (let step = 0; step <= steps; step += 1) {
      const along = (step / steps) * reach;
      const key = Cells.key(
        Math.floor((origin.x + direction.x * along) / CELL),
        Math.floor((origin.y + direction.y * along) / CELL),
        Math.floor((origin.z + direction.z * along) / CELL),
      );
      if (key === last) continue;
      last = key;
      for (const triangle of this.#cells.get(key) ?? []) {
        a.fromArray(this.points, this.index[triangle]! * 4);
        b.fromArray(this.points, this.index[triangle + 1]! * 4);
        c.fromArray(this.points, this.index[triangle + 2]! * 4);
        if (!ray.intersectTriangle(a, b, c, onlyFacing, hit)) continue;
        nearest = Math.min(nearest, hit.distanceTo(origin));
      }
    }
    return nearest <= reach ? nearest : Infinity;
  }
}

export interface Fitting {
  readonly skeleton: Skeleton;
  findPokes(): Poke[];
  findHoles(eye: THREE.Vector3, spots: readonly THREE.Vector3[]): THREE.Vector3[];
  extent(): THREE.Box3;
  carriedBy(bone: Bone): THREE.Vector3[];
}

interface Cover {
  readonly part: number;
  readonly vertex: number;
  readonly by: number;
}

export function fit(look: Look, { cover, openAir, everyVertex }: Fit = SNUG): Fitting {
  const form = new PartsForm(BONES);
  const body = shapeBody(look);
  dressForm(form, body);
  const { parts } = form;
  const skeleton = createSkeleton(encodeLook(look));
  const matrices = new Float32Array(BONE_FLOATS);
  const [origin, direction, inward] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  const findCovers = () => {
    const rest = parts.map((part) => new Cells(part.position, part.index));
    const covers: Cover[] = [];
    parts.forEach((part, index) => {
      for (let vertex = 0; vertex < part.position.length; vertex += 4 * everyVertex) {
        origin.fromArray(part.position, vertex);
        direction.fromArray(part.normal, vertex).normalize();
        rest.forEach((cells, by) => {
          if (parts[by]!.name === part.name) return;
          const gap = cells.hits(origin, direction, cover);
          if (gap > TOUCHING && gap < cover) covers.push({ part: index, vertex, by });
        });
      }
    });
    return covers;
  };
  let covers: readonly Cover[] | null = null;
  const posed = () => {
    skeleton.root.updateMatrixWorld(true);
    writeBones(matrices, 0, skeleton, body);
    return parts.map((part) => pose(part, matrices));
  };
  return {
    skeleton,
    findPokes() {
      covers ??= findCovers();
      const shapes = posed();
      const cells = shapes.map(({ points }, part) => new Cells(points, parts[part]!.index));
      return covers.flatMap(({ part, vertex, by }): Poke[] => {
        const { points, facings } = shapes[part]!;
        direction.fromArray(facings, vertex).normalize();
        origin.fromArray(points, vertex).addScaledVector(direction, 1e-4);
        inward.copy(direction).negate();
        const depth = cells[by]!.hits(origin, inward, THIN, true);
        if (depth === Infinity || cells.some((other) => other.hits(origin, direction, openAir) < openAir)) return [];
        return [{ depth, inner: parts[part]!.name, outer: parts[by]!.name, at: Array.from(parts[part]!.position.subarray(vertex, vertex + 3)) }];
      });
    },
    findHoles(eye, spots) {
      const cells = posed().map(({ points }, part) => new Cells(points, parts[part]!.index));
      return spots.filter((spot) => {
        const reach = direction.subVectors(spot, eye).length() + BEHIND_THE_SPOT;
        direction.normalize();
        const nearest = (onlyFacing: boolean) => Math.min(...cells.map((each) => each.hits(eye, direction, reach, onlyFacing)));
        return nearest(false) < nearest(true);
      });
    },
    extent() {
      const box = new THREE.Box3();
      for (const { points } of posed()) for (let at = 0; at < points.length; at += 4) box.expandByPoint(origin.fromArray(points, at));
      return box;
    },
    carriedBy(bone) {
      const index = BONES.indexOf(bone);
      return posed().flatMap(({ points }, part) => {
        const { bones } = parts[part]!;
        const carried = Array.from({ length: points.length / 4 }, (_, vertex) => vertex * 4).filter((at) => (bones[at] === index && bones[at + 2]! < CARRIED) || (bones[at + 1] === index && bones[at + 2]! > 255 - CARRIED));
        return carried.map((at) => new THREE.Vector3().fromArray(points, at));
      });
    },
  };
}
