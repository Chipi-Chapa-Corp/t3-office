import { distanceToCollider, FLIGHT_STEP_MS, type ThingSpot, WORLD_SCALE } from "@t3-office/protocol";
import * as THREE from "three";
import { colliderAt, FURTHEST, GRAVITY, type Launch, nearbyColliders, shelfUnder, spotOf } from "./flight.ts";
import type { PlacingWorld } from "./placing.ts";
import type { GlidingBody } from "./thing.ts";

const SUBSTEPS = 5;
const STEP = FLIGHT_STEP_MS / 1000;
const DT = STEP / SUBSTEPS;
const LONGEST = 150;
const FLOATS_AT = 8.6;
const DRAG = 0.042;
const CURVE = 0.35;
const HIGHEST_BANK = 0.42;
const OFF_THE_WALL = 0.35;
const SKID = 7;
const STOPS_BELOW = 0.12;
const TURNS_PER_METRE = 1.9;
const RISE = { seconds: 7.5, fastest: 2.3, wakesIn: 1.2, east: -0.55, south: 0.22, sway: 0.24, lean: 0.16 } as const;

const UP = new THREE.Vector3(0, 1, 0);

export function glide({ at: start, turn: startTurn, velocity: push }: Launch, { radius }: GlidingBody, world: PlacingWorld): ThingSpot[] {
  const at = start.clone();
  const velocity = push.clone();
  const normal = new THREE.Vector3();
  const heading = new THREE.Vector3();
  const bank = new THREE.Quaternion();
  const turn = startTurn.clone();
  const colliders = nearbyColliders(world, at, FURTHEST);
  const spots = [spotOf(at, turn)];
  let isStalled = false;
  let spin = 0;

  const advance = (): boolean => {
    const pace = Math.hypot(velocity.x, velocity.z);
    const lift = isStalled ? 0 : Math.min(1.04, (pace / FLOATS_AT) ** 2);
    velocity.y -= GRAVITY * (1 - lift) * DT;
    velocity.multiplyScalar(1 - DRAG * velocity.length() * DT);
    if (!isStalled && pace > 0) velocity.applyAxisAngle(UP, (CURVE * (1 - lift) * DT * FLOATS_AT) / Math.max(pace, 2));
    at.addScaledVector(velocity, DT);
    spin += pace * TURNS_PER_METRE * DT;
    const wall = colliderAt(colliders, at.x, at.y, at.z, radius, normal);
    if (wall) {
      at.addScaledVector(normal, radius - distanceToCollider(wall, at.x / WORLD_SCALE, at.z / WORLD_SCALE) * WORLD_SCALE);
      const into = velocity.dot(normal);
      if (into < 0) velocity.addScaledVector(normal, -(1 + OFF_THE_WALL) * into).multiplyScalar(OFF_THE_WALL);
      isStalled = true;
    }
    const floor = Math.max(world.groundAt(at.x, at.z, at.y), shelfUnder(colliders, at.x, at.z, at.y + radius));
    if (at.y > floor) return true;
    at.y = floor;
    velocity.y = 0;
    isStalled = true;
    const speed = velocity.length();
    velocity.multiplyScalar(speed > SKID * DT ? 1 - (SKID * DT) / speed : 0);
    return velocity.length() > STOPS_BELOW;
  };

  for (let isMoving = true; isMoving && spots.length < LONGEST; ) {
    for (let i = 0; i < SUBSTEPS && isMoving; i += 1) isMoving = advance();
    heading.copy(velocity).normalize();
    const lean = Math.min(HIGHEST_BANK, Math.max(0, -velocity.y) * 0.12);
    turn.setFromAxisAngle(UP, spin).premultiply(bank.setFromAxisAngle(heading, -lean));
    spots.push(spotOf(at, turn));
  }
  return spots;
}

export function rise({ at: start, turn }: Pick<Launch, "at" | "turn">): ThingSpot[] {
  const at = start.clone();
  const lean = new THREE.Quaternion();
  const angles = new THREE.Euler();
  return Array.from({ length: Math.round(RISE.seconds / STEP) }, (_, i) => {
    const seconds = i * STEP;
    const awake = 1 - Math.exp(-seconds / RISE.wakesIn);
    if (i > 0) at.add(new THREE.Vector3(RISE.east + Math.sin(seconds * 1.9) * RISE.sway, RISE.fastest, RISE.south + Math.cos(seconds * 1.4) * RISE.sway).multiplyScalar(awake * STEP));
    lean.setFromEuler(angles.set(Math.cos(seconds * 1.4) * RISE.lean * awake, 0, -Math.sin(seconds * 1.9) * RISE.lean * awake)).multiply(turn);
    return spotOf(at, lean);
  });
}
