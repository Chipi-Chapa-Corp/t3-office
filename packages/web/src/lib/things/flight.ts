import { type Collider, distanceToCollider, FLIGHT_STEP_MS, type ThingSpot, WORLD_SCALE } from "@t3-office/protocol";
import * as THREE from "three";
import { holdInNet, type Hoop, touchHoop } from "./hoop.ts";
import type { PlacingWorld } from "./placing.ts";
import type { FragileBody, RollingBody } from "./thing.ts";

export const GRAVITY = 12;
const SUBSTEPS = 5;
const LONGEST = 150;
export const DT = FLIGHT_STEP_MS / 1000 / SUBSTEPS;
const SETTLES_BELOW = 0.9;
const STANDS_BELOW = 0.12;
const GRIP = 0.82;
const OFF_THE_HOOP = 0.7;
const TIRED_AFTER = 90;
const SLOPE_REACH = 0.12;
const REACH = 0.3;
export const FURTHEST = 40;
const CLOSE = { within: 2, until: 1.5 } as const;
const UP = new THREE.Vector3(0, 1, 0);

export interface FlightWorld extends PlacingWorld {
  readonly hoops: readonly Hoop[];
}

export interface Launch {
  readonly at: THREE.Vector3;
  readonly turn: THREE.Quaternion;
  readonly velocity: THREE.Vector3;
  readonly spin: THREE.Vector3;
}

const round = (value: number) => Math.round(value * 10_000) / 10_000;

export function spotOf(at: THREE.Vector3, turn: THREE.Quaternion): ThingSpot {
  return { at: [round(at.x), round(at.y), round(at.z)], turn: [round(turn.x), round(turn.y), round(turn.z), round(turn.w)] };
}

export function shelfUnder(colliders: readonly Collider[], x: number, z: number, height: number): number {
  let best = -Infinity;
  for (const collider of colliders) {
    if (collider.top <= best || collider.top > height) continue;
    if (distanceToCollider(collider, x / WORLD_SCALE, z / WORLD_SCALE) <= 0) best = collider.top;
  }
  return best;
}

export function nearbyColliders({ colliders }: Pick<PlacingWorld, "colliders">, { x, z }: Pick<THREE.Vector3, "x" | "z">, reach: number): Collider[] {
  const nearby = reach / WORLD_SCALE;
  return colliders.filter((collider) => Math.abs(collider.x - x / WORLD_SCALE) < collider.reachX + nearby && Math.abs(collider.y - z / WORLD_SCALE) < collider.reachY + nearby);
}

export function colliderAt(colliders: readonly Collider[], worldX: number, height: number, worldZ: number, reach: number, normal: THREE.Vector3): Collider | null {
  const [x, y] = [worldX / WORLD_SCALE, worldZ / WORLD_SCALE];
  let nearness = reach / WORLD_SCALE;
  let nearest: Collider | null = null;
  for (const collider of colliders) {
    if (height >= collider.top || height < collider.bottom) continue;
    if (Math.abs(x - collider.x) > collider.reachX + nearness || Math.abs(y - collider.y) > collider.reachY + nearness) continue;
    const distance = distanceToCollider(collider, x, y);
    if (distance < nearness) [nearness, nearest] = [distance, collider];
  }
  if (!nearest) return null;
  const wall = nearest;
  const away = (dx: number, dy: number) => distanceToCollider(wall, x + dx, y + dy);
  normal.set(away(0.5, 0) - away(-0.5, 0), 0, away(0, 0.5) - away(0, -0.5));
  if (normal.lengthSq() < 1e-6) normal.set(x - wall.x, 0, y - wall.y);
  normal.normalize();
  return wall;
}

export function plunge({ at: start, turn: startTurn, velocity: push, spin }: Launch, { radius }: FragileBody, world: PlacingWorld): ThingSpot[] {
  const [at, velocity, turn] = [start.clone(), push.clone(), startTurn.clone()];
  const [axis, step, normal] = [spin.clone().normalize(), new THREE.Quaternion(), new THREE.Vector3()];
  const colliders = nearbyColliders(world, at, FURTHEST);
  const spots = [spotOf(at, turn)];
  for (let isWhole = true; isWhole && spots.length < LONGEST; ) {
    for (let i = 0; i < SUBSTEPS && isWhole; i += 1) {
      velocity.y -= GRAVITY * DT;
      at.addScaledVector(velocity, DT);
      const floor = Math.max(world.groundAt(at.x, at.z, at.y), shelfUnder(colliders, at.x, at.z, at.y + radius));
      isWhole = at.y - radius > floor && colliderAt(colliders, at.x, at.y, at.z, radius, normal) === null;
    }
    turn.premultiply(step.setFromAxisAngle(axis, spin.length() * DT * SUBSTEPS));
    spots.push(spotOf(at, turn));
  }
  return spots;
}

export function roll({ at: start, turn: startTurn, velocity: push, spin: twist }: Launch, { radius, bounce, drag }: RollingBody, world: FlightWorld): ThingSpot[] {
  const at = start.clone();
  const turn = startTurn.clone();
  const velocity = push.clone();
  const spin = twist.clone();
  const normal = new THREE.Vector3();
  const step = new THREE.Quaternion();
  const reachable = { colliders: nearbyColliders(world, at, FURTHEST) };
  const seenFrom = at.clone();
  const spots = [spotOf(at, turn)];
  let colliders = nearbyColliders(reachable, at, CLOSE.within);
  let isRolling = false;

  const advance = () => {
    velocity.y -= GRAVITY * DT;
    at.addScaledVector(velocity, DT);
    if (at.distanceTo(seenFrom) > CLOSE.until) colliders = nearbyColliders(reachable, seenFrom.copy(at), CLOSE.within);
    const wall = colliderAt(colliders, at.x, at.y - radius * REACH, at.z, radius, normal);
    if (wall) {
      at.addScaledVector(normal, radius - distanceToCollider(wall, at.x / WORLD_SCALE, at.z / WORLD_SCALE) * WORLD_SCALE);
      const into = velocity.dot(normal);
      if (into < 0) velocity.addScaledVector(normal, -(1 + bounce) * into);
    }
    for (const hoop of world.hoops) {
      const inside = touchHoop(hoop, at, radius, normal);
      const into = velocity.dot(normal);
      if (inside > 0) at.addScaledVector(normal, inside);
      if (inside > 0 && into < 0) velocity.addScaledVector(normal, -(1 + bounce * OFF_THE_HOOP) * into);
      holdInNet(hoop, at, velocity, DT);
    }
    const ground = world.groundAt(at.x, at.z, at.y);
    const shelf = shelfUnder(colliders, at.x, at.z, at.y - radius * REACH);
    const floor = Math.max(ground, shelf);
    isRolling = false;
    if (at.y - radius <= floor) {
      normal.copy(UP);
      if (ground >= shelf) {
        const [east, south] = [world.groundAt(at.x + SLOPE_REACH, at.z, at.y) - ground, world.groundAt(at.x, at.z + SLOPE_REACH, at.y) - ground];
        if (Math.max(Math.abs(east), Math.abs(south)) < SLOPE_REACH * 1.5) normal.set(-east / SLOPE_REACH, 1, -south / SLOPE_REACH).normalize();
      }
      at.y = floor + radius;
      const into = velocity.dot(normal);
      if (into < 0) velocity.addScaledVector(normal, into < -SETTLES_BELOW ? -(1 + bounce) * into : -into);
      isRolling = into > -SETTLES_BELOW;
      if (!isRolling) [velocity.x, velocity.z] = [velocity.x * GRIP, velocity.z * GRIP];
      const speed = velocity.length();
      const slowing = drag * (spots.length > TIRED_AFTER ? 4 : 1) * DT;
      if (isRolling) velocity.multiplyScalar(speed > slowing ? 1 - slowing / speed : 0);
      spin.crossVectors(UP, velocity).divideScalar(radius);
    }
    const turning = spin.length();
    if (turning > 1e-4) turn.premultiply(step.setFromAxisAngle(normal.copy(spin).divideScalar(turning), turning * DT)).normalize();
  };

  while (spots.length < LONGEST) {
    for (let i = 0; i < SUBSTEPS; i += 1) advance();
    spots.push(spotOf(at, turn));
    if (isRolling && velocity.length() < STANDS_BELOW) break;
  }
  return spots;
}
