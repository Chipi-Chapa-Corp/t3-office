import * as THREE from "three";
import { letFly } from "./falling.ts";
import { GRAVITY, type Launch } from "./flight.ts";
import type { PlacingWorld } from "./placing.ts";
import type { ThingSpec } from "./thing.ts";

const REACHED = { nearest: 2.5, furthest: 22 } as const;
const FORGIVES = 0.3;
const CHEST = 1.2;
const CLOSE_ENOUGH = 0.12;
const TRIES = 6;
const GLIDES = 1.5;
const STEEPEST = 0.9;
const PACE = { least: 6, perMetre: 0.55 } as const;

export function findFriend(people: Iterable<THREE.Vector3>, from: THREE.Vector3, yaw: number): THREE.Vector3 | null {
  let best: THREE.Vector3 | null = null;
  let least = FORGIVES;
  for (const person of people) {
    const [dx, dz] = [person.x - from.x, person.z - from.z];
    const distance = Math.hypot(dx, dz);
    if (distance < REACHED.nearest || distance > REACHED.furthest) continue;
    const off = Math.abs(Math.atan2(Math.sin(Math.atan2(dx, dz) - yaw), Math.cos(Math.atan2(dx, dz) - yaw)));
    if (off < least) [best, least] = [person, off];
  }
  return best;
}

export function passTo(friend: THREE.Vector3, spec: ThingSpec, launch: Pick<Launch, "at" | "turn">, spinOf: (velocity: THREE.Vector3) => THREE.Vector3, world: PlacingWorld): Launch {
  const [dx, dz] = [friend.x - launch.at.x, friend.z - launch.at.z];
  const distance = Math.hypot(dx, dz);
  const pace = PACE.least + distance * PACE.perMetre;
  const chest = friend.y + CHEST;
  const falls = spec.body.type === "disc" ? GLIDES : GRAVITY;
  let [yaw, up] = [Math.atan2(dx, dz), Math.asin(Math.min(1, (falls * distance) / pace ** 2)) / 2];
  let best: { readonly velocity: THREE.Vector3; readonly miss: number } | null = null;
  for (let i = 0; i < TRIES && (best === null || best.miss > CLOSE_ENOUGH); i += 1) {
    const velocity = new THREE.Vector3(Math.sin(yaw) * Math.cos(up), Math.sin(up), Math.cos(yaw) * Math.cos(up)).multiplyScalar(pace);
    const path = letFly(spec, { ...launch, velocity, spin: spinOf(velocity) }, world);
    const near = path.reduce((a, b) => (Math.hypot(b.at[0] - friend.x, b.at[2] - friend.z) < Math.hypot(a.at[0] - friend.x, a.at[2] - friend.z) ? b : a));
    const [side, high] = [((near.at[0] - friend.x) * dz - (near.at[2] - friend.z) * dx) / distance, near.at[1] - chest];
    const miss = Math.hypot(near.at[0] - friend.x, high, near.at[2] - friend.z);
    if (best === null || miss < best.miss) best = { velocity, miss };
    yaw -= side / distance;
    up = THREE.MathUtils.clamp(up - high / distance, -STEEPEST, STEEPEST);
  }
  return { ...launch, velocity: best!.velocity, spin: spinOf(best!.velocity) };
}
