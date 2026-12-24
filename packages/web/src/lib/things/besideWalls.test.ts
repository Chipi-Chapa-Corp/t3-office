import { type Collider, createCollider, WORLD_SCALE } from "@t3-office/protocol";
import * as THREE from "three";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { Actor } from "../people/testing/actor.ts";
import { Doll } from "../people/testing/doll.ts";
import { LOOKS } from "../people/testing/looks.ts";
import { PLAYER_COLLISION_RADIUS } from "../playerMotion.ts";
import { KINDS, carveThings } from "./catalog.ts";
import { type Solid, cutsBetween, solidOfCarving } from "./testing/clearance.ts";
import type { ThingSpec } from "./thing.ts";

const NEAREST = PLAYER_COLLISION_RADIUS * WORLD_SCALE;
const LONG = 200;
const SETTLED = 1.2;
const DEEPEST = 0.03;
const OFF_THE_NECK = 0.001;
const INTO_THE_BODY = 0.025;
const EXCUSED: readonly { readonly what: RegExp; readonly upTo: number; readonly because: string }[] = [
  { what: /^umbrella used/, upTo: 0.45, because: "the open canopy is wider than the person" },
  { what: /^party_balloon/, upTo: 0.1, because: "it floats on a string and is soft" },
  { what: /^sparkler used/, upTo: 0.1, because: "it is held out at arm's length" },
  { what: /^bubble_hoop used/, upTo: 0.29, because: "it is a stick as long as an arm, swept through the air" },
  { what: /^book used in front/, upTo: 0.1, because: "it is read at the distance of the eyes" },
  { what: /^traffic_cone .* in front/, upTo: 0.145, because: "it is as wide as the space that is left" },
  { what: /^tally .* in front/, upTo: 0.18, because: "the board is as wide as the person and stands on legs" },
  { what: /^kite carried/, upTo: 0.085, because: "with its ribbon it is longer than the person is wide and only fits along the wall" },
  { what: / with walls on both sides/, upTo: 0.1, because: "a guitar and its player do not fit a doorway sideways" },
  { what: /^(tally|straw_hat|\w+_guitar used)/, upTo: 0.065, because: "the elbows stand out from the sides" },
];

const slab = (side: number, ahead: number): Collider => createCollider((side * (NEAREST + 1)) / WORLD_SCALE, (ahead * (NEAREST + 1)) / WORLD_SCALE, side ? 1 / WORLD_SCALE : LONG, ahead ? 1 / WORLD_SCALE : LONG, 3);
const WALLS = {
  "on the right": [slab(-1, 0)],
  "on the left": [slab(1, 0)],
  "in front": [slab(0, 1)],
  "with walls on both sides": [slab(-1, 0), slab(1, 0)],
} as const;
const pastWall = {
  "on the right": (x: number, _z: number) => -NEAREST - x,
  "on the left": (x: number, _z: number) => x - NEAREST,
  "in front": (_x: number, z: number) => z - NEAREST,
  "with walls on both sides": (x: number, _z: number) => Math.abs(x) - NEAREST,
} as const;

const carving = carveThings();
const solids = new Map<string, Solid>();
const solidFor = (asset: string): Solid => {
  const solid = solids.get(asset) ?? solidOfCarving(carving[asset]!);
  solids.set(asset, solid);
  return solid;
};
const isHeldInUse = ({ use }: ThingSpec) => ["consume", "read", "raise", "play", "pour", "tune"].includes(use.type);
const limitOf = (name: string) => EXCUSED.find(({ what }) => what.test(name))?.upTo ?? DEEPEST;
const corner = new THREE.Vector3();

describe("full hands beside a wall", () => {
  beforeAll(() => void vi.useFakeTimers({ toFake: ["performance"] }));
  afterAll(() => void vi.useRealTimers());

  it.each(Object.entries(KINDS).filter(([, { carry, use }]) => carry.type === "held" && use.type !== "fixed"))("keep out of it, and out of the clothes: %s", (kind, spec) => {
    const wrong: string[] = [];
    for (const isUsed of isHeldInUse(spec) ? [false, true] : [false]) for (const place of Object.keys(WALLS) as (keyof typeof WALLS)[]) {
      const actor = new Actor(LOOKS.tee!);
      const doll = new Doll(LOOKS.tee!, actor.skeleton);
      actor.walls = WALLS[place];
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
          past[what] = Math.max(past[what], pastWall[place](x, z));
        }
      };
      for (const arm of [right, left]) watch("arm", arm, new THREE.Matrix4());
      for (const { asset, matrix: offset } of spec.pieces(motion)) {
        if (!offset || asset === "water_drop") continue;
        const at = matrix.clone().multiply(offset);
        watch("thing", solidFor(asset).triangles, at);
        inside = Math.max(inside, ...cutsBetween(solidFor(asset), at, actor.body, doll).map(({ depth }) => depth));
      }
      const name = `${kind} ${isUsed ? "used" : "carried"} ${place}`;
      for (const [what, depth] of Object.entries(past)) if (depth > limitOf(name)) wrong.push(`${name}: the ${what} is ${(depth * 100).toFixed(1)} cm in the wall`);
      const { spine, head } = actor.body.gait;
      const { x, z } = spine.worldToLocal(head.getWorldPosition(corner));
      if (Math.hypot(x, z) > OFF_THE_NECK) wrong.push(`${name}: the head is ${(Math.hypot(x, z) * 100).toFixed(1)} cm off the neck`);
      if (inside > INTO_THE_BODY) wrong.push(`${name}: ${(inside * 100).toFixed(1)} cm in the body`);
    }
    expect(wrong, wrong.join(" | ")).toEqual([]);
  }, 60_000);
});
