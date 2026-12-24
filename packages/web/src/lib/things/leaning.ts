import { type Collider, distanceToCollider, type ThingSpot, WORLD_SCALE } from "@t3-office/protocol";
import * as THREE from "three";
import { colliderAt } from "./flight.ts";
import { type PlacingWorld, standAt, type Wish } from "./placing.ts";
import type { Outline } from "./outline.ts";
import { collideThing, overlap, reachAlong, restOn, type Stance } from "./spots.ts";
import { CELL, MIDDLE, type Relief, type Surface } from "./surface.ts";
import type { Leaning, ThingSpec } from "./thing.ts";

const REACH = 1.5;
const LOWEST = 0.7;
const HIGH = 1.4;
const OUT = 0.5;
const MOST_SUPPORTS = 6;
const TOUCHING = 0.0005;
const ATTEMPTS = 4;
const FREE = 0.06;
const EVEN = 0.03;
const STEADY = 0.45;
const OVER_KERBS = 0.16;
const ALONG = [0, 0.4, -0.4, 0.8, -0.8] as const;

export interface LeaningWorld extends PlacingWorld {
  readonly supports: readonly Collider[];
  obstaclesNear(x: number, z: number): readonly Collider[];
  surfaceIn(around: THREE.Box3): Surface;
  outlineOf(spec: ThingSpec, way: Leaning): Outline | null;
}

const toward = new THREE.Vector3();

function supportsNear({ x, z }: Pick<Wish, "x" | "z">, { supports, groundAt }: Pick<LeaningWorld, "supports" | "groundAt">): Collider[] {
  const gapTo = (support: Collider) => distanceToCollider(support, x / WORLD_SCALE, z / WORLD_SCALE) * WORLD_SCALE;
  const high = groundAt(x, z) + LOWEST;
  return supports.filter((support) => support.top > high && gapTo(support) < REACH).sort((a, b) => gapTo(a) - gapTo(b)).slice(0, MOST_SUPPORTS);
}

function leanAt(spec: ThingSpec, { rest }: Leaning, { columns, rows, outs }: Outline, start: Wish, column: number, ground: number, relief: Relief, world: LeaningWorld): ThingSpot | null {
  const [sin, cos] = [Math.sin(start.yaw), Math.cos(start.yaw)];
  const [aheadAcross, aheadOut] = [sin * toward.z - cos * toward.x, sin * toward.x + cos * toward.z];
  let stance = standAt(spec, start.x, start.z, start.yaw, world);
  for (let i = 0; stance && i < ATTEMPTS; i += 1) {
    const { x, y, z, pitch }: Stance = stance;
    const [away, drop, raised] = [x * toward.x + z * toward.z, Math.sin(pitch), (y - ground) / CELL];
    let gap = Infinity;
    let touchesAt = 0;
    let behind = Infinity;
    for (let point = 0; point < outs.length; point += 1) {
      const height = rows[point]! - drop * (aheadAcross * columns[point]! + (aheadOut * outs[point]!) / CELL);
      if (height * CELL < OVER_KERBS) continue;
      const [cell, row] = [column + columns[point]!, Math.round(height + raised)];
      const room = relief.ahead(cell, row) - away - outs[point]!;
      behind = Math.min(behind, away + outs[point]! - relief.behind(cell, row));
      if (room < gap) [gap, touchesAt] = [room, height * CELL];
    }
    if (touchesAt < STEADY || behind + gap < OUT) return null;
    stance = standAt(spec, x + toward.x * gap, z + toward.z * gap, start.yaw, world);
    if (!stance || Math.hypot(stance.x - start.x, stance.z - start.z) > REACH) return null;
    if (Math.abs(gap) < TOUCHING || (stance.y === y && stance.pitch === pitch)) return restOn(rest, stance);
  }
  return null;
}

function isClear(spec: ThingSpec, spot: ThingSpot, support: Collider, { obstaclesNear, groundAt }: LeaningWorld): boolean {
  const [x, y, z] = spot.at;
  const own = collideThing(spec.model, { ...spot, at: [x - toward.x * FREE, y, z - toward.z * FREE] });
  const floor = Math.max(0, groundAt(x, z)) + EVEN;
  return !obstaclesNear(x, z).some((other) => other !== support && other.top > floor && own.some((part) => overlap(part, other)));
}

export function findLean(spec: ThingSpec, wish: Wish, world: LeaningWorld): ThingSpot | null {
  const { leaning } = spec;
  if (!leaning) return null;
  const ground = world.groundAt(wish.x, wish.z);
  const around = new THREE.Box3().setFromCenterAndSize(new THREE.Vector3(wish.x, ground + HIGH / 2, wish.z), new THREE.Vector3(REACH * 3, HIGH, REACH * 3));
  const supports = supportsNear(wish, world);
  if (supports.length === 0) return null;
  const surface = world.surfaceIn(around);
  for (const support of supports) {
    colliderAt([support], wish.x, ground, wish.z, REACH, toward);
    toward.negate();
    const facing = Math.atan2(toward.x, toward.z);
    const turnFrom = (way: Leaning) => Math.cos(facing - way.toward - wish.yaw);
    const way = leaning.reduce((best, other) => (turnFrom(other) > turnFrom(best) ? other : best));
    const yaw = facing - way.toward;
    const [alongX, alongZ] = [toward.z, -toward.x];
    const [side, ahead] = way.hold;
    const hold = side * Math.cos(way.toward) - ahead * Math.sin(way.toward);
    const middle = (support.x * WORLD_SCALE - wish.x) * alongX + (support.y * WORLD_SCALE - wish.z) * alongZ;
    const half = (reachAlong(support, alongX, alongZ) - support.round) * WORLD_SCALE;
    const outline = world.outlineOf(spec, way);
    if (!outline) return null;
    const near = distanceToCollider(support, wish.x / WORLD_SCALE, wish.z / WORLD_SCALE) * WORLD_SCALE - OUT;
    const front = wish.x * toward.x + wish.z * toward.z + near - OUT;
    const relief = surface.facing({ toward, from: new THREE.Vector3(wish.x, ground, wish.z), front });
    const slides = new Set(ALONG.map((shift) => Math.round((THREE.MathUtils.clamp(hold + shift, middle - half, middle + half) - hold) / CELL)));
    for (const cells of slides) {
      const slide = cells * CELL;
      const spot = leanAt(spec, way, outline, { x: wish.x + alongX * slide + toward.x * near, z: wish.z + alongZ * slide + toward.z * near, yaw }, MIDDLE + cells, ground, relief, world);
      if (spot && isClear(spec, spot, support, world)) return spot;
    }
  }
  return null;
}
