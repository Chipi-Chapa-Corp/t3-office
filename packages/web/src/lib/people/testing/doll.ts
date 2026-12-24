import { type Look, encodeLook } from "@t3-office/protocol";
import * as THREE from "three";
import type { Grid } from "../../physics/testing/solid.ts";
import { type Body, shapeBody } from "../anatomy.ts";
import { BONES, type Bone, FIGURE_UNIT, Form, type Sheet } from "../form.ts";
import { dressForm } from "../sew.ts";
import { BONE_FLOATS, type Skeleton, writeBones } from "../skeleton.ts";

export const PARTS = ["right arm", "left arm", "legs", "head", "torso", "bag"] as const;
export type Part = (typeof PARTS)[number];

interface Cloth {
  readonly part: Part;
  readonly position: Float32Array;
  readonly bones: Uint8Array;
  readonly index: Uint16Array;
  readonly reach: ReadonlyMap<number, THREE.Box3>;
}

const LIMBS: readonly (readonly [Part, RegExp])[] = [
  ["right arm", /^left(Arm|Elbow|Wrist|Fingers|Thumb)$/],
  ["left arm", /^right(Arm|Elbow|Wrist|Fingers|Thumb)$/],
  ["legs", /Leg|Knee|Ankle/],
  ["head", /head|mouth|gaze|lashes|smile/],
];

function partOf(bones: Uint8Array): Part {
  const counts = new Map<Part, number>();
  for (let at = 0; at < bones.length; at += 4) {
    const bone: Bone = BONES[bones[bones[at + 2]! > 127 ? at + 1 : at]!]!;
    const part = LIMBS.find(([, pattern]) => pattern.test(bone))?.[0] ?? "torso";
    counts.set(part, (counts.get(part) ?? 0) + 1);
  }
  return [...counts].sort((a, b) => b[1] - a[1])[0]![0];
}

function reachOf(position: Float32Array, bones: Uint8Array): ReadonlyMap<number, THREE.Box3> {
  const reach = new Map<number, THREE.Box3>();
  const spot = new THREE.Vector3();
  for (let at = 0; at < position.length; at += 4) for (const bone of [bones[at]!, bones[at + 1]!]) {
    const box = reach.get(bone) ?? new THREE.Box3();
    reach.set(bone, box.expandByPoint(spot.fromArray(position, at)));
  }
  return reach;
}

class Wardrobe extends Form {
  readonly clothes: Cloth[] = [];

  override covered(_isCovered: (point: readonly [number, number, number]) => boolean, work: () => void): void {
    work();
  }

  override sheet(sheet: Sheet): void {
    const alone = new Form(BONES);
    alone.sheet(sheet);
    const { position, skin, index } = alone.build();
    const sewn = Float32Array.from(position, (value) => (value / 32767) * FIGURE_UNIT);
    this.clothes.push({ part: partOf(skin), position: sewn, bones: skin, index, reach: reachOf(sewn, skin) });
  }
}

const sewn = new Map<string, readonly Cloth[]>();

function sew(look: Look, hasHat: boolean): readonly Cloth[] {
  const order = encodeLook(look) + hasHat;
  const known = sewn.get(order);
  if (known) return known;
  const wardrobe = new Wardrobe(BONES);
  dressForm(wardrobe, shapeBody(look), hasHat);
  const others = look.bag === "none" ? [] : sew({ ...look, bag: "none" }, hasHat);
  const drawn = new Set(others.map(({ position }) => position.join()));
  const clothes = wardrobe.clothes.map((cloth): Cloth => (look.bag === "none" || cloth.part !== "torso" || drawn.has(cloth.position.join()) ? cloth : { ...cloth, part: "bag" }));
  sewn.set(order, clothes);
  return clothes;
}

export class Doll {
  readonly #body: Body;
  readonly #clothes: readonly Cloth[];
  readonly #matrices = new Float32Array(BONE_FLOATS);

  constructor(
    look: Look,
    readonly skeleton: Skeleton,
    hasHat = false,
  ) {
    this.#body = shapeBody(look);
    this.#clothes = sew(look, hasHat);
  }

  trianglesIn(into: THREE.Matrix4, near: Grid | null = null): Readonly<Record<Part, Float32Array>> {
    this.skeleton.root.updateWorldMatrix(true, true);
    writeBones(this.#matrices, 0, this.skeleton, this.#body);
    const turned = new THREE.Matrix4();
    const poses: THREE.Matrix4[] = [];
    for (let at = 0; at < this.#matrices.length; at += 12) {
      const m = this.#matrices.subarray(at, at + 12);
      turned.set(m[0]!, m[1]!, m[2]!, m[3]!, m[4]!, m[5]!, m[6]!, m[7]!, m[8]!, m[9]!, m[10]!, m[11]!, 0, 0, 0, 1).premultiply(into);
      poses.push(turned.clone());
      const { elements: e } = turned;
      m.set([e[0]!, e[4]!, e[8]!, e[12]!, e[1]!, e[5]!, e[9]!, e[13]!, e[2]!, e[6]!, e[10]!, e[14]!]);
    }
    const room = near && new THREE.Box3(new THREE.Vector3(...near.low), new THREE.Vector3(...near.size).multiplyScalar(near.cell).add(new THREE.Vector3(...near.low)));
    const isNear = ({ reach }: Cloth) => !room || [...reach].some(([bone, box]) => room.intersectsBox(box.clone().applyMatrix4(poses[bone]!)));
    return Object.fromEntries(
      PARTS.map((part) => {
        const clothes = this.#clothes.filter((cloth) => cloth.part === part && isNear(cloth));
        const triangles = new Float32Array(clothes.reduce((sum, { index }) => sum + index.length * 3, 0));
        let at = 0;
        for (const { position, bones, index } of clothes) {
          const posed = this.#pose(position, bones);
          for (const vertex of index) {
            triangles[at] = posed[vertex * 3]!;
            triangles[at + 1] = posed[vertex * 3 + 1]!;
            triangles[at + 2] = posed[vertex * 3 + 2]!;
            at += 3;
          }
        }
        return [part, triangles];
      }),
    ) as Record<Part, Float32Array>;
  }

  #pose(position: Float32Array, bones: Uint8Array): Float32Array {
    const posed = new Float32Array((position.length / 4) * 3);
    const m = this.#matrices;
    for (let at = 0, to = 0; at < position.length; at += 4) {
      const [x, y, z, share] = [position[at]!, position[at + 1]!, position[at + 2]!, bones[at + 2]! / 255];
      for (let row = 0; row < 3; row += 1, to += 1) {
        const [a, b] = [bones[at]! * 12 + row * 4, bones[at + 1]! * 12 + row * 4];
        posed[to] = (m[a]! * x + m[a + 1]! * y + m[a + 2]! * z + m[a + 3]!) * (1 - share) + (m[b]! * x + m[b + 1]! * y + m[b + 2]! * z + m[b + 3]!) * share;
      }
    }
    return posed;
  }
}
