import { type Collider, distanceToCollider, FLIGHT_STEP_MS, type ThingSpot, WORLD_SCALE } from "@t3-office/protocol";
import * as THREE from "three";
import type { PlacingWorld } from "./placing.ts";
import type { RollingBody } from "./thing.ts";

const GRAVITY = 12;
const SUBSTEPS = 5;
const LONGEST = 150;
const DT = FLIGHT_STEP_MS / 1000 / SUBSTEPS;
const SETTLES_BELOW = 0.9;
const STANDS_BELOW = 0.12;
const GRIP = 0.82;
const TIRED_AFTER = 90;
const SLOPE_REACH = 0.12;
const REACH = 0.3;
const UP = new THREE.Vector3(0, 1, 0);

export interface Launch {
  readonly at: THREE.Vector3;
  readonly turn: THREE.Quaternion;
  readonly velocity: THREE.Vector3;
}

const round = (value: number) => Math.round(value * 10_000) / 10_000;

function spotOf(at: THREE.Vector3, turn: THREE.Quaternion): ThingSpot {
  return { at: [round(at.x), round(at.y), round(at.z)], turn: [round(turn.x), round(turn.y), round(turn.z), round(turn.w)] };
}

function shelfUnder(colliders: readonly Collider[], x: number, z: number, height: number): number {
  let best = -Infinity;
  for (const collider of colliders) {
    if (collider.top <= best || collider.top > height) continue;
    if (distanceToCollider(collider, x / WORLD_SCALE, z / WORLD_SCALE) <= 0) best = collider.top;
  }
  return best;
}

function blockedBy(colliders: readonly Collider[], at: THREE.Vector3, radius: number, normal: THREE.Vector3): boolean {
  const [x, y] = [at.x / WORLD_SCALE, at.z / WORLD_SCALE];
  let deepest = radius / WORLD_SCALE;
  let nearest: Collider | null = null;
  for (const collider of colliders) {
    if (at.y - radius * REACH >= collider.top) continue;
    if (Math.abs(x - collider.x) > collider.reachX + deepest || Math.abs(y - collider.y) > collider.reachY + deepest) continue;
    const distance = distanceToCollider(collider, x, y);
    if (distance < deepest) [deepest, nearest] = [distance, collider];
  }
  if (!nearest) return false;
  const away = (dx: number, dy: number) => distanceToCollider(nearest, x + dx, y + dy);
  normal.set(away(0.5, 0) - away(-0.5, 0), 0, away(0, 0.5) - away(0, -0.5));
  if (normal.lengthSq() < 1e-6) normal.set(x - nearest.x, 0, y - nearest.y);
  normal.normalize();
  at.addScaledVector(normal, radius - deepest * WORLD_SCALE);
  return true;
}

export function letFly({ at: start, turn: startTurn, velocity: push }: Launch, { radius, bounce, drag }: RollingBody, world: PlacingWorld): ThingSpot[] {
  const at = start.clone();
  const turn = startTurn.clone();
  const velocity = push.clone();
  const spin = new THREE.Vector3().crossVectors(UP, velocity).multiplyScalar(0.6 / radius);
  const normal = new THREE.Vector3();
  const roll = new THREE.Quaternion();
  const colliders = world.colliders.filter(({ x, y }) => Math.hypot(x * WORLD_SCALE - at.x, y * WORLD_SCALE - at.z) < 60);
  const spots = [spotOf(at, turn)];
  let isRolling = false;

  const advance = () => {
    velocity.y -= GRAVITY * DT;
    at.addScaledVector(velocity, DT);
    if (blockedBy(colliders, at, radius, normal)) {
      const into = velocity.dot(normal);
      if (into < 0) velocity.addScaledVector(normal, -(1 + bounce) * into);
    }
    const ground = world.groundAt(at.x, at.z);
    const shelf = shelfUnder(colliders, at.x, at.z, at.y - radius * REACH);
    const floor = Math.max(ground, shelf);
    isRolling = false;
    if (at.y - radius <= floor) {
      normal.copy(UP);
      if (ground >= shelf) {
        const [east, south] = [world.groundAt(at.x + SLOPE_REACH, at.z) - ground, world.groundAt(at.x, at.z + SLOPE_REACH) - ground];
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
    if (turning > 1e-4) turn.premultiply(roll.setFromAxisAngle(normal.copy(spin).divideScalar(turning), turning * DT)).normalize();
  };

  while (spots.length < LONGEST) {
    for (let i = 0; i < SUBSTEPS; i += 1) advance();
    spots.push(spotOf(at, turn));
    if (isRolling && velocity.length() < STANDS_BELOW) break;
  }
  return spots;
}
