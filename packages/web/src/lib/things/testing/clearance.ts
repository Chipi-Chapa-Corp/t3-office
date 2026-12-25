import * as THREE from "three";
import { type Grid, type Point, depthAt, fill, gridAround, isAnyFull, sharedCells, windowAround } from "../../physics/testing/solid.ts";
import { type Doll, PARTS, type Part } from "../../people/testing/doll.ts";
import { KIT_UNIT, type PackedGeometry } from "../../world/kitFormat.ts";
import type { Carver } from "../../world/carver.ts";
import type { BearerBody } from "../bearerBody.ts";

const MARGIN = 0.03;
const WRIST = 0.081;
const PALM = 0.0085;
const HEM = 0.8;

export type Limb = "hand" | "forearm" | "upper arm" | "hem" | Exclude<Part, "right arm" | "left arm">;

export interface Cut {
  readonly limb: Limb;
  readonly side: "right" | "left" | "";
  readonly depth: number;
}

export interface Solid {
  readonly triangles: Float32Array;
  readonly grid: Grid;
  readonly isFull: Uint8Array;
  readonly depths: Float64Array;
}

export function solidOf(triangles: Float32Array): Solid {
  const { size } = gridAround(triangles, 0.01, 0);
  const cell = THREE.MathUtils.clamp((Math.max(...size) * 0.01) / 70, 0.004, 0.013);
  const grid = gridAround(triangles, cell, MARGIN);
  const isFull = fill(grid, triangles);
  return { triangles, grid, isFull, depths: new Float64Array(isFull.length) };
}

export function solidOfCarving(make: () => Carver): Solid {
  return solidOfModel(make().build());
}

export function solidOfModel({ position, index }: Pick<PackedGeometry, "position" | "index">): Solid {
  return solidOf(Float32Array.from({ length: index.length * 3 }, (_, i) => (position[index[Math.floor(i / 3)]! * 4 + (i % 3)]! / 32767) * KIT_UNIT));
}

export function solidsOf(make: (asset: string) => Solid): (asset: string) => Solid {
  const known = new Map<string, Solid>();
  return (asset) => {
    const solid = known.get(asset) ?? make(asset);
    known.set(asset, solid);
    return solid;
  };
}

const corner = new THREE.Vector3();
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

function depthIn({ grid, isFull, depths }: Solid, cell: Point): number {
  const at = cell[0] + grid.size[0] * (cell[1] + grid.size[1] * cell[2]);
  return (depths[at] ||= depthAt(grid, isFull, cell));
}

function overlap(solid: Solid, part: Part, triangles: Float32Array, toWorld: THREE.Matrix4, body: BearerBody): Cut[] {
  const { grid, isFull } = solid;
  const reached = windowAround(grid, triangles);
  if (!reached || !isAnyFull(grid, isFull, reached)) return [];
  const person = fill(reached.grid, triangles);
  const found = new Map<string, Cut>();
  for (const cell of sharedCells(grid, isFull, reached, person)) {
    spot.set(...cell).addScalar(0.5).multiplyScalar(grid.cell).add(corner.set(...reached.grid.low)).applyMatrix4(toWorld);
    const { limb, side } = limbOf(part, spot, body);
    const inThing = depthIn(solid, [cell[0] + reached.from[0], cell[1] + reached.from[1], cell[2] + reached.from[2]]);
    const depth = limb === "hand" ? inThing : Math.max(inThing, depthAt(reached.grid, person, cell));
    if (depth > (found.get(limb + side)?.depth ?? 0)) found.set(limb + side, { limb, side, depth });
  }
  return [...found.values()];
}

export function cutsBetween(solid: Solid, place: THREE.Matrix4, body: BearerBody, doll: Doll): Cut[] {
  const posed = doll.trianglesIn(place.clone().invert(), solid.grid);
  return PARTS.flatMap((part) => overlap(solid, part, posed[part], place, body));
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
