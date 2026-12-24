import { type Collider, createCollider, distanceToCollider, WORLD_SCALE } from "@t3-office/protocol";
import * as THREE from "three";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { Actor } from "../people/testing/actor.ts";
import { LOOKS } from "../people/testing/looks.ts";
import { createMap } from "../physics/testing/officeMap.ts";
import { type MapPoint, PLAYER_COLLISION_RADIUS } from "../playerMotion.ts";
import { DOOR } from "../world/shopPlan.ts";
import { carveThings, KINDS } from "./catalog.ts";
import { pushedAlong, walkWith } from "./cycling.ts";
import { type Solid, solidOfCarving } from "./testing/clearance.ts";

const layout = createMap(2, 3);
const START: MapPoint = { x: 600, y: 2300 };
const STRIDE = 0.05;
const DEEPEST = 0.03;
const LONG = 20;
const NEAREST = PLAYER_COLLISION_RADIUS * WORLD_SCALE;
const PASSAGE = DOOR.w - DOOR.jamb * 2;
const carving = carveThings();
const solids = new Map<string, Solid>();
const solidFor = (asset: string): Solid => {
  const solid = solids.get(asset) ?? solidOfCarving(carving[asset]!);
  solids.set(asset, solid);
  return solid;
};
const corner = new THREE.Vector3();
const PUSHED = Object.entries(KINDS).filter(([, { carry }]) => carry.type === "beside");

const wall = (side: number, ahead: number, wide: number, deep: number): Collider => createCollider(START.x + side / WORLD_SCALE, START.y + ahead / WORLD_SCALE, wide / 2 / WORLD_SCALE, deep / 2 / WORLD_SCALE, 3);
const onTheLeft = [wall(NEAREST + LONG / 2, 0, LONG, LONG)];
const onTheRight = [wall(-NEAREST - LONG / 2, 0, LONG, LONG)];
const inFront = [wall(0, 3 + LONG / 2, LONG, LONG)];
const gap = (width: number) => [-1, 1].map((side) => wall(side * (width / 2 + LONG / 2), 3, LONG, 0.3));

interface Walked {
  readonly metres: number;
  readonly deepest: number;
}

function push(kind: string, walls: readonly Collider[], metres: number): Walked {
  const spec = KINDS[kind]!;
  let at = START;
  for (let i = 0; i < metres / STRIDE; i += 1) at = walkWith(pushedAlong(spec)!, at, { x: at.x, y: at.y + STRIDE / WORLD_SCALE }, 0, walls, layout, 0);
  const actor = new Actor(LOOKS.tee!);
  actor.root.position.set(at.x * WORLD_SCALE, 0, at.y * WORLD_SCALE);
  actor.hold(`${kind}:one`, false);
  for (const _ of actor.play({ pace: 0 }, 0.2));
  const { matrix, motion } = actor.bearers.carriageOf("me", `${kind}:one`)!;
  let deepest = 0;
  for (const { asset, matrix: offset } of spec.pieces(motion)) {
    if (!offset) continue;
    const { triangles } = solidFor(asset);
    const placed = matrix.clone().multiply(offset);
    for (let i = 0; i < triangles.length; i += 3) {
      const { x, z } = corner.fromArray(triangles, i).applyMatrix4(placed);
      for (const wall of walls) deepest = Math.max(deepest, -distanceToCollider(wall, x / WORLD_SCALE, z / WORLD_SCALE) * WORLD_SCALE);
    }
  }
  return { metres: (at.y - START.y) * WORLD_SCALE, deepest };
}

beforeAll(() => void vi.useFakeTimers({ toFake: ["performance"] }));
afterAll(() => void vi.useRealTimers());

describe.each(PUSHED)("a %s walked by the side", (kind) => {
  it("goes as far as its owner where nothing is in the way", () => {
    expect(push(kind, [], 6).metres).toBeCloseTo(6, 3);
  });

  it.each(Object.entries({ "along a wall on its side": onTheLeft, "along a wall on the other side": onTheRight, "straight at a wall": inFront }))("stays out of the wall: %s", (_where, walls) => {
    expect(push(kind, walls, 6).deepest).toBeLessThan(DEEPEST);
  });

  it("fits through the door of a shop", () => {
    const { metres, deepest } = push(kind, gap(PASSAGE), 6);
    expect(metres).toBeGreaterThan(5);
    expect(deepest).toBeLessThan(DEEPEST);
  });

  it("is steered round the corner of a house that only it would hit", () => {
    const { metres, deepest } = push(kind, [wall(0.2 + LONG / 2, 3 + LONG / 2, LONG, LONG)], 6);
    expect(metres).toBeGreaterThan(5);
    expect(deepest).toBeLessThan(DEEPEST);
  });

  it("never locks its owner out, however narrow the gap", () => {
    expect(push(kind, gap(NEAREST * 2 + 0.04), 6).metres).toBeGreaterThan(5);
  });
});
