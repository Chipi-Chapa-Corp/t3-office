import { FLIGHT_STEP_MS, type ThingSpot } from "@t3-office/protocol";
import * as THREE from "three";
import { colliderAt, FURTHEST, type Launch, nearbyColliders, shelfUnder, spotOf } from "./flight.ts";
import type { PlacingWorld } from "./placing.ts";
import type { SoaringBody } from "./thing.ts";

const SUBSTEPS = 5;
const DT = FLIGHT_STEP_MS / 1000 / SUBSTEPS;
const LONGEST = 158;
const TIRES = { after: 85, for: 35 } as const;
const GRAVITY = 7;
const CRUISES_AT = 4.2;
const LIFT = GRAVITY / CRUISES_AT ** 2;
const DRAG = LIFT / 9;
const SLOWEST = 0.5;
const CURVE = 0.3;
const BANK = 1.1;
const OFF_THE_WALL = 0.12;
const SKID = 5;
const STOPS_BELOW = 0.15;
const NOSE_DROPS = 0.9;

export function soar({ at: start, velocity: push }: Launch, { radius }: SoaringBody, world: PlacingWorld): ThingSpot[] {
  const at = start.clone();
  const colliders = nearbyColliders(world, at, FURTHEST);
  const away = new THREE.Vector3();
  const curve = Math.sin(start.x * 5.1 + start.z * 3.7) * CURVE;
  let speed = push.length();
  let yaw = Math.atan2(push.x, push.z);
  let climb = Math.asin(push.y / speed);
  let hasLanded = false;
  const spots: ThingSpot[] = [];
  const remember = (bank: number) => spots.push(spotOf(at, new THREE.Quaternion().setFromEuler(new THREE.Euler(-climb, yaw, bank, "YXZ"))));

  const steer = (): void => {
    const lift = LIFT * THREE.MathUtils.clamp(1 - (spots.length - TIRES.after) / TIRES.for, 0, 1);
    climb += ((lift * speed ** 2 - GRAVITY * Math.cos(climb)) / speed) * DT;
    speed = Math.max(SLOWEST, speed - (GRAVITY * Math.sin(climb) + DRAG * speed ** 2) * DT);
    yaw += curve * DT;
  };
  const skid = (): void => {
    climb *= NOSE_DROPS;
    speed = Math.max(0, speed - SKID * DT);
  };
  const advance = (): void => {
    const ahead = hasLanded ? 1 : Math.cos(climb);
    at.x += Math.sin(yaw) * ahead * speed * DT;
    at.z += Math.cos(yaw) * ahead * speed * DT;
    if (!hasLanded) at.y += Math.sin(climb) * speed * DT;
    if (colliderAt(colliders, at.x, at.y + radius, at.z, radius, away)) {
      at.addScaledVector(away, radius);
      [yaw, speed] = [Math.atan2(away.x, away.z), speed * OFF_THE_WALL];
      if (!hasLanded) [climb, speed] = [-Math.PI / 2, Math.max(SLOWEST, speed)];
    }
    const floor = Math.max(world.groundAt(at.x, at.z, at.y), shelfUnder(colliders, at.x, at.z, at.y + radius));
    if (!hasLanded && at.y > floor) return;
    if (!hasLanded) [climb, speed] = [Math.atan2(Math.sin(climb), Math.cos(climb)), speed * Math.abs(Math.cos(climb))];
    hasLanded = true;
    at.y = floor;
  };

  remember(0);
  while (spots.length < LONGEST && !(hasLanded && speed < STOPS_BELOW)) {
    for (let i = 0; i < SUBSTEPS; i += 1) {
      (hasLanded ? skid : steer)();
      advance();
    }
    remember(hasLanded ? 0 : -curve * BANK);
  }
  climb = 0;
  remember(0);
  return spots;
}
