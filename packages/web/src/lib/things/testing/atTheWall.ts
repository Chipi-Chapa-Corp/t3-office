import { type Collider, type Look, createCollider, WORLD_SCALE } from "@t3-office/protocol";
import * as THREE from "three";
import { Actor } from "../../people/testing/actor.ts";
import { Doll } from "../../people/testing/doll.ts";
import { PLAYER_COLLISION_RADIUS } from "../../playerMotion.ts";
import { carveThings, KINDS } from "../catalog.ts";
import { type Solid, cutsBetween, solidOfCarving } from "./clearance.ts";

const NEAREST = PLAYER_COLLISION_RADIUS * WORLD_SCALE;
const LONG = 200;
const SETTLED = 1.2;

const slab = (side: number, ahead: number): Collider => createCollider((side * (NEAREST + 1)) / WORLD_SCALE, (ahead * (NEAREST + 1)) / WORLD_SCALE, side ? 1 / WORLD_SCALE : LONG, ahead ? 1 / WORLD_SCALE : LONG, 3);

interface Place {
  readonly walls: readonly Collider[];
  readonly past: (x: number, z: number) => number;
}

export const PLACES = {
  "on the right": { walls: [slab(-1, 0)], past: (x) => -NEAREST - x },
  "on the left": { walls: [slab(1, 0)], past: (x) => x - NEAREST },
  "in front": { walls: [slab(0, 1)], past: (_x, z) => z - NEAREST },
  "with walls on both sides": { walls: [slab(-1, 0), slab(1, 0)], past: (x) => Math.abs(x) - NEAREST },
} satisfies Readonly<Record<string, Place>>;

export const TIGHT_PLACES = {
  ...PLACES,
  "with its back to it": { walls: [slab(0, -1)], past: (_x, z) => -NEAREST - z },
  "in a corner": { walls: [slab(-1, 0), slab(0, 1)], past: (x, z) => Math.max(-NEAREST - x, z - NEAREST) },
} satisfies Readonly<Record<string, Place>>;

export interface Fit {
  readonly past: Readonly<Record<"arm" | "thing", number>>;
  readonly inside: number;
  readonly offTheNeck: number;
}

const carving = carveThings();
const solids = new Map<string, Solid>();
const solidFor = (asset: string): Solid => {
  const solid = solids.get(asset) ?? solidOfCarving(carving[asset]!);
  solids.set(asset, solid);
  return solid;
};
const corner = new THREE.Vector3();

export function standAt({ walls, past: pastWall }: Place, look: Look, kind: string, isUsed: boolean): Fit {
  const actor = new Actor(look);
  const doll = new Doll(look, actor.skeleton);
  actor.walls = walls;
  const id = `${kind}:one`;
  actor.hold(id, isUsed, isUsed ? 1 : 0);
  for (const _ of actor.play({ pace: 0 }, SETTLED));
  const { matrix, motion } = actor.bearers.carriageOf("me", id)!;
  const { "right arm": right, "left arm": left } = doll.trianglesIn(new THREE.Matrix4());
  const past = { arm: 0, thing: 0 };
  let inside = 0;
  const watch = (what: keyof typeof past, triangles: Float32Array, at: THREE.Matrix4) => {
    for (let i = 0; i < triangles.length; i += 3) {
      const { x, z } = corner.fromArray(triangles, i).applyMatrix4(at);
      past[what] = Math.max(past[what], pastWall(x, z));
    }
  };
  for (const arm of [right, left]) watch("arm", arm, new THREE.Matrix4());
  for (const { asset, matrix: offset } of KINDS[kind]!.pieces(motion)) {
    if (!offset || asset === "water_drop") continue;
    const at = matrix.clone().multiply(offset);
    watch("thing", solidFor(asset).triangles, at);
    inside = Math.max(inside, ...cutsBetween(solidFor(asset), at, actor.body, doll).map(({ depth }) => depth));
  }
  const { spine, head } = actor.body.gait;
  const { x, z } = spine.worldToLocal(head.getWorldPosition(corner));
  return { past, inside, offTheNeck: Math.hypot(x, z) };
}
