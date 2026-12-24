import * as THREE from "three";
import { type Grid, type Point, centreOf, depthsOf, fill, gridAround, indexOf, spotOf, windowAround, windowOn } from "../../physics/testing/solid.ts";
import type { Actor } from "../../people/testing/actor.ts";
import { type Doll, PARTS, type Part } from "../../people/testing/doll.ts";
import { KIT_UNIT } from "../../world/kitFormat.ts";
import type { Carver } from "../../world/carver.ts";
import type { BearerBody } from "../bearerBody.ts";

const MARGIN = 0.03;
const WRIST = 0.081;
const PALM = 0.0085;
const HEM = 0.8;
const DEEP_ENOUGH = 0.05;

export type Limb = "hand" | "forearm" | "upper arm" | "hem" | Exclude<Part, "right arm" | "left arm">;

export interface Cut {
  readonly limb: Limb;
  readonly side: "right" | "left" | "";
  readonly into: Part;
  readonly depth: number;
  readonly litres: number;
  readonly at: Point;
}

export interface Solid {
  readonly triangles: Float32Array;
  readonly grid: Grid;
  readonly isFull: Uint8Array;
  readonly depths: Float32Array;
}

export function solidOf(triangles: Float32Array): Solid {
  const { size } = gridAround(triangles, 0.01, 0);
  const cell = THREE.MathUtils.clamp((Math.max(...size) * 0.01) / 70, 0.004, 0.013);
  const grid = gridAround(triangles, cell, MARGIN);
  const isFull = fill(grid, triangles);
  return { triangles, grid, isFull, depths: depthsOf(grid, isFull) };
}

export function solidOfCarving(make: () => Carver): Solid {
  const { position, index } = make().build();
  return solidOf(Float32Array.from({ length: index.length * 3 }, (_, i) => (position[index[Math.floor(i / 3)]! * 4 + (i % 3)]! / 32767) * KIT_UNIT));
}

const [spot, shoulder, elbow, hand, along] = Array.from({ length: 5 }, () => new THREE.Vector3()) as [THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3];
const upperArm = new THREE.Line3(shoulder, elbow);
const forearm = new THREE.Line3(elbow, hand);

function limbOf(part: Part, at: THREE.Vector3, { arms, gait, scale }: BearerBody): Pick<Cut, "limb" | "side"> {
  if (part !== "right arm" && part !== "left arm") {
    const isHem = part === "torso" && gait.bodyPivot.worldToLocal(along.copy(at)).y < HEM;
    return { limb: isHem ? "hem" : part, side: "" };
  }
  const arm = arms[part === "right arm" ? 0 : 1];
  const side = part === "right arm" ? "right" : "left";
  arm.shoulder.getWorldPosition(shoulder);
  arm.elbow.getWorldPosition(elbow);
  arm.hand.getWorldPosition(hand);
  const fromUpper = upperArm.closestPointToPoint(at, true, along).distanceTo(at);
  const fromFore = forearm.closestPointToPoint(at, true, along).distanceTo(at);
  if (fromUpper < fromFore) return { limb: "upper arm", side };
  return { limb: along.distanceTo(hand) < WRIST * scale ? "hand" : "forearm", side };
}

function overlap({ grid, isFull, depths }: Solid, part: Part, triangles: Float32Array, toWorld: THREE.Matrix4, body: BearerBody): Cut[] {
  const reached = windowAround(grid, triangles);
  if (!reached) return [];
  const person = fill(reached.grid, triangles);
  const shared: Point[] = [];
  person.forEach((full, i) => {
    const spot = spotOf(reached.grid, i);
    if (full && isFull[indexOf(grid, spot, reached.from)]) shared.push(spot);
  });
  if (shared.length === 0) return [];
  const edge = Math.ceil(DEEP_ENOUGH / grid.cell);
  const [least, most] = [Math.min, Math.max].map((pick, i) => [0, 1, 2].map((axis) => shared.reduce((so, spot) => pick(so, spot[axis]!), shared[0]![axis]!) + (i ? edge : -edge)) as unknown as Point) as [Point, Point];
  const near = windowOn(reached.grid, least, most)!;
  const within = depthsOf(near.grid, Uint8Array.from({ length: near.grid.size[0] * near.grid.size[1] * near.grid.size[2] }, (_, i) => person[indexOf(reached.grid, spotOf(near.grid, i), near.from)]!));
  const litre = grid.cell ** 3 * 1000;
  const found = new Map<string, { limb: Limb; side: Cut["side"]; into: Part; depth: number; litres: number; at: Point }>();
  shared.forEach((cell) => {
    const outer = indexOf(grid, cell, reached.from);
    spot.set(...centreOf(grid, outer)).applyMatrix4(toWorld);
    const { limb, side } = limbOf(part, spot, body);
    const depth = Math.min(0.2, limb === "hand" ? depths[outer]! : Math.max(within[indexOf(near.grid, [cell[0] - near.from[0], cell[1] - near.from[1], cell[2] - near.from[2]])]!, depths[outer]!));
    const cut = found.get(limb + side) ?? { limb, side, into: part, depth: 0, litres: 0, at: [0, 0, 0] };
    cut.litres += litre;
    if (depth > cut.depth) Object.assign(cut, { depth, at: body.gait.root.worldToLocal(spot).toArray() });
    found.set(limb + side, cut);
  });
  return [...found.values()];
}

export function cutsBetween(solid: Solid, place: THREE.Matrix4, { body }: Pick<Actor, "body">, doll: Doll, parts: readonly Part[] = PARTS): Cut[] {
  const posed = doll.trianglesIn(place.clone().invert(), solid.grid);
  return parts.flatMap((part) => overlap(solid, part, posed[part], place, body));
}

const [triangle, nearest] = [new THREE.Triangle(), new THREE.Vector3()];

export function gapBetween({ triangles }: Solid, place: THREE.Matrix4, { arms, scale }: BearerBody, index: 0 | 1): number {
  arms[index].hand.getWorldPosition(hand).applyMatrix4(place.clone().invert());
  let least = Infinity;
  for (let at = 0; at < triangles.length; at += 9) {
    triangle.a.fromArray(triangles, at);
    triangle.b.fromArray(triangles, at + 3);
    triangle.c.fromArray(triangles, at + 6);
    least = Math.min(least, triangle.closestPointToPoint(hand, nearest).distanceTo(hand));
  }
  return least - PALM * scale;
}
