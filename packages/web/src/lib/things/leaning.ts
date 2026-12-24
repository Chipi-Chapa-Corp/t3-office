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
const DEEPEST = REACH + OUT;
const MOST_SUPPORTS = 6;
const TOUCHING = 0.0005;
const ATTEMPTS = 4;
const REHEARSALS = 3;
const AT_ONCE_MS = 2;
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
  outlineOf(spec: ThingSpec, way: Leaning): Generator<null, Outline | null>;
}

const toward = new THREE.Vector3();
const at = new THREE.Vector3();

function supportsNear({ x, z }: Pick<Wish, "x" | "z">, { supports, groundAt }: Pick<LeaningWorld, "supports" | "groundAt">): Collider[] {
  const high = groundAt(x, z) + LOWEST;
  return nearbyColliders({ colliders: supports }, { x, z }, REACH)
    .map((support) => ({ support, gap: distanceToCollider(support, x / WORLD_SCALE, z / WORLD_SCALE) * WORLD_SCALE }))
    .filter(({ support, gap }) => support.top > high && support.bottom < high && gap < REACH)
    .sort((a, b) => a.gap - b.gap)
    .slice(0, MOST_SUPPORTS)
    .map(({ support }) => support);
}

function leanAt(spec: ThingSpec, { rest }: Leaning, { columns, rows, outs, span }: Outline, start: Wish, ground: number, relief: Relief, world: LeaningWorld): ThingSpot | null {
  const [sin, cos] = [Math.sin(start.yaw), Math.cos(start.yaw)];
  const [aheadAcross, aheadOut] = [sin * toward.z - cos * toward.x, sin * toward.x + cos * toward.z];
  let stance = standAt(spec, start.x, start.z, start.yaw, world);
  for (let i = 0; stance && i < ATTEMPTS; i += 1) {
    const { x, y, z, pitch }: Stance = stance;
    const [drop, level] = [Math.sin(pitch), Math.cos(pitch)];
    const [away, raised] = [x * toward.x + z * toward.z, (y - ground) / CELL];
    const tipped = Math.ceil((Math.abs(drop) * TALLEST) / CELL);
    const slack = tipped * CELL * Math.abs(aheadOut);
    const nearest = relief.nearestAhead(MIDDLE + span[0] - tipped, MIDDLE + span[1] + tipped);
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
      const room = relief.ahead(MIDDLE + Math.round(at.x), Math.round(at.y + raised)) - away - at.z;
      if (room < gap) [gap, touchesAt] = [room, at.y * CELL];
    }
    if (touchesAt < STEADY) return null;
    stance = standAt(spec, x + toward.x * gap, z + toward.z * gap, start.yaw, world);
    if (!stance || Math.hypot(stance.x - start.x, stance.z - start.z) > REACH) return null;
    if (Math.abs(gap) >= TOUCHING && (stance.y !== y || stance.pitch !== pitch)) continue;
    for (let point = outs.length - 1; point >= 0 && away + gap + outs[point]! - slack - relief.furthestBehind < OUT; point -= 1) {
      if (place(point) && away + gap + at.z - relief.behind(MIDDLE + Math.round(at.x), Math.round(at.y + raised)) < OUT) return null;
    }
    return restOn(rest, stance);
  }
  return null;
}

function isClear(spec: ThingSpec, spot: ThingSpot, support: Collider, { obstaclesNear, groundAt, rise }: LeaningWorld): boolean {
  const [x, y, z] = spot.at;
  const own = collideThing(spec.model, { ...spot, at: [x - toward.x * FREE, y, z - toward.z * FREE] });
  const floor = Math.max(rise, groundAt(x, z)) + EVEN;
  return !obstaclesNear(x, z).some((other) => other !== support && other.top > floor && other.bottom < floor + HIGH && own.some((part) => overlap(part, other)));
}

function boxAround({ x, z }: Pick<Wish, "x" | "z">, ground: number): THREE.Box3 {
  return new THREE.Box3().setFromCenterAndSize(new THREE.Vector3(x, ground + HIGH / 2, z), new THREE.Vector3(REACH + DEEPEST, HIGH / 2, REACH + DEEPEST).multiplyScalar(2));
}

export type Search = Generator<null, ThingSpot | null>;

export function advance(search: Search): IteratorResult<null, ThingSpot | null> {
  const from = performance.now();
  let step = search.next();
  while (!step.done && performance.now() - from < AT_ONCE_MS) step = search.next();
  return step;
}

export function* seekLean(spec: ThingSpec, wish: Wish, world: LeaningWorld): Search {
  const { leaning } = spec;
  if (!leaning) return null;
  const ground = world.groundAt(wish.x, wish.z);
  const supports = supportsNear(wish, world);
  if (supports.length === 0) return null;
  yield null;
  const surface = world.surfaceIn(boxAround(wish, ground));
  yield null;
  yield* surface.cut();
  for (const support of supports) {
    colliderAt([support], wish.x, ground, wish.z, REACH, toward);
    const ahead = toward.negate().clone();
    const facing = Math.atan2(ahead.x, ahead.z);
    const turnFrom = (way: Leaning) => Math.cos(facing - way.toward - wish.yaw);
    const way = leaning.reduce((best, other) => (turnFrom(other) > turnFrom(best) ? other : best));
    const yaw = facing - way.toward;
    const [alongX, alongZ] = [ahead.z, -ahead.x];
    const [side, forward] = way.hold;
    const hold = side * Math.cos(way.toward) - forward * Math.sin(way.toward);
    const middle = (support.x * WORLD_SCALE - wish.x) * alongX + (support.y * WORLD_SCALE - wish.z) * alongZ;
    const half = (reachAlong(support, alongX, alongZ) - support.round) * WORLD_SCALE;
    const outline = yield* world.outlineOf(spec, way);
    if (!outline) return null;
    yield null;
    const near = distanceToCollider(support, wish.x / WORLD_SCALE, wish.z / WORLD_SCALE) * WORLD_SCALE - OUT;
    const away = wish.x * ahead.x + wish.z * ahead.z + near;
    for (const slide of new Set(ALONG.map((shift) => THREE.MathUtils.clamp(hold + shift, middle - half, middle + half) - hold))) {
      const [x, z] = [wish.x + alongX * slide, wish.z + alongZ * slide];
      const relief = yield* surface.facing({ toward: ahead, from: new THREE.Vector3(x, ground, z), front: away - OUT, furthest: away + DEEPEST });
      yield null;
      toward.copy(ahead);
      const spot = leanAt(spec, way, outline, { x: x + ahead.x * near, z: z + ahead.z * near, yaw }, ground, relief, world);
      if (spot && isClear(spec, spot, support, world)) return spot;
      yield null;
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
  const { rise, groundAt, surfaceIn, outlineOf } = world;
  const wall = createCollider(x / WORLD_SCALE, (z + OUT) / WORLD_SCALE, REACH / WORLD_SCALE, FREE / WORLD_SCALE, groundAt(x, z) + HIGH);
  const stage = { colliders: [], supports: [wall], obstaclesNear: () => [], rise, groundAt, surfaceIn, outlineOf };
  const turns = Array.from({ length: REHEARSALS }, () => (spec.leaning ?? []).map((way) => -way.toward)).flat();
  const goOn = (steps: Search | null) => {
    const search = steps ?? (turns.length > 0 ? seekLean(spec, { x, z, yaw: turns.pop()! }, stage) : null);
    if (search) setTimeout(() => goOn(advance(search).done ? null : search));
  };
  goOn(null);
}
