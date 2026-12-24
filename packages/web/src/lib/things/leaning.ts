import { type Collider, createCollider, distanceToCollider, type ThingSpot, WORLD_SCALE } from "@t3-office/protocol";
import * as THREE from "three";
import { colliderAt, nearbyColliders } from "./flight.ts";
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
const REHEARSALS = 4;
const FREE = 0.06;
const EVEN = 0.03;
const STEADY = 0.45;
const OVER_KERBS = 0.16;
const TALLEST = 1.5;
const ALONG = [0, 0.4, -0.4, 0.8, -0.8] as const;

export interface LeaningWorld extends PlacingWorld {
  readonly supports: readonly Collider[];
  obstaclesNear(x: number, z: number): readonly Collider[];
  surfaceIn(around: THREE.Box3): Surface;
  outlineOf(spec: ThingSpec, way: Leaning): Outline | null;
}

const toward = new THREE.Vector3();
const at = new THREE.Vector3();

function supportsNear({ x, z }: Pick<Wish, "x" | "z">, { supports, groundAt }: Pick<LeaningWorld, "supports" | "groundAt">): Collider[] {
  const high = groundAt(x, z) + LOWEST;
  return nearbyColliders({ colliders: supports }, { x, z }, REACH)
    .map((support) => ({ support, gap: distanceToCollider(support, x / WORLD_SCALE, z / WORLD_SCALE) * WORLD_SCALE }))
    .filter(({ support, gap }) => support.top > high && gap < REACH)
    .sort((a, b) => a.gap - b.gap)
    .slice(0, MOST_SUPPORTS)
    .map(({ support }) => support);
}

function leanAt(spec: ThingSpec, { rest }: Leaning, { columns, rows, outs, span }: Outline, start: Wish, column: number, ground: number, relief: Relief, world: LeaningWorld): ThingSpot | null {
  const [sin, cos] = [Math.sin(start.yaw), Math.cos(start.yaw)];
  const [aheadAcross, aheadOut] = [sin * toward.z - cos * toward.x, sin * toward.x + cos * toward.z];
  let stance = standAt(spec, start.x, start.z, start.yaw, world);
  for (let i = 0; stance && i < ATTEMPTS; i += 1) {
    const { x, y, z, pitch }: Stance = stance;
    const [drop, level] = [Math.sin(pitch), Math.cos(pitch)];
    const [away, raised] = [x * toward.x + z * toward.z, (y - ground) / CELL];
    const tipped = Math.ceil((Math.abs(drop) * TALLEST) / CELL);
    const slack = tipped * CELL * Math.abs(aheadOut);
    const nearest = relief.nearestAhead(column + span[0] - tipped, column + span[1] + tipped);
    const place = (point: number) => {
      const [across, up, out] = [columns[point]!, rows[point]!, outs[point]! / CELL];
      const ahead = aheadAcross * across + aheadOut * out;
      const shift = ahead * (level - 1) + up * drop;
      at.set(across + aheadAcross * shift, up * level - ahead * drop, (out + aheadOut * shift) * CELL);
      return at.y * CELL >= OVER_KERBS;
    };
    let gap = Infinity;
    let touchesAt = 0;
    for (let point = 0; point < outs.length && nearest - away - outs[point]! - slack < gap; point += 1) {
      if (!place(point)) continue;
      const room = relief.ahead(Math.round(column + at.x), Math.round(at.y + raised)) - away - at.z;
      if (room < gap) [gap, touchesAt] = [room, at.y * CELL];
    }
    if (touchesAt < STEADY) return null;
    stance = standAt(spec, x + toward.x * gap, z + toward.z * gap, start.yaw, world);
    if (!stance || Math.hypot(stance.x - start.x, stance.z - start.z) > REACH) return null;
    if (Math.abs(gap) >= TOUCHING && (stance.y !== y || stance.pitch !== pitch)) continue;
    for (let point = outs.length - 1; point >= 0 && away + gap + outs[point]! - slack - relief.furthestBehind < OUT; point -= 1) {
      if (place(point) && away + gap + at.z - relief.behind(Math.round(column + at.x), Math.round(at.y + raised)) < OUT) return null;
    }
    return restOn(rest, stance);
  }
  return null;
}

function isClear(spec: ThingSpec, spot: ThingSpot, support: Collider, { obstaclesNear, groundAt }: LeaningWorld): boolean {
  const [x, y, z] = spot.at;
  const own = collideThing(spec.model, { ...spot, at: [x - toward.x * FREE, y, z - toward.z * FREE] });
  const floor = Math.max(0, groundAt(x, z)) + EVEN;
  return !obstaclesNear(x, z).some((other) => other !== support && other.top > floor && own.some((part) => overlap(part, other)));
}

function boxAround({ x, z }: Pick<Wish, "x" | "z">, ground: number): THREE.Box3 {
  return new THREE.Box3().setFromCenterAndSize(new THREE.Vector3(x, ground + HIGH / 2, z), new THREE.Vector3(REACH * 3, HIGH, REACH * 3));
}

export function* seekLean(spec: ThingSpec, wish: Wish, world: LeaningWorld): Generator<null, ThingSpot | null> {
  const { leaning } = spec;
  if (!leaning) return null;
  const ground = world.groundAt(wish.x, wish.z);
  const supports = supportsNear(wish, world);
  if (supports.length === 0) return null;
  const surface = world.surfaceIn(boxAround(wish, ground));
  for (const support of supports) {
    if (support !== supports[0]) yield null;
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

export function findLean(spec: ThingSpec, wish: Wish, world: LeaningWorld): ThingSpot | null {
  const search = seekLean(spec, wish, world);
  let step = search.next();
  while (!step.done) step = search.next();
  return step.value;
}

export function rehearseLean(spec: ThingSpec, { x, z }: Pick<Wish, "x" | "z">, world: LeaningWorld): void {
  const { groundAt, surfaceIn, outlineOf } = world;
  const wall = createCollider(x / WORLD_SCALE, (z + OUT) / WORLD_SCALE, REACH / WORLD_SCALE, FREE / WORLD_SCALE, groundAt(x, z) + HIGH);
  const stage = { colliders: [], supports: [wall], obstaclesNear: () => [], groundAt, surfaceIn, outlineOf };
  const turns = Array.from({ length: REHEARSALS }, () => (spec.leaning ?? []).map((way) => -way.toward)).flat();
  for (const yaw of turns) setTimeout(() => findLean(spec, { x, z, yaw }, stage));
}
