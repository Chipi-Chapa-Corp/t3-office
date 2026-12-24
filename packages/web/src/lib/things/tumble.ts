import { distanceToCollider, FLIGHT_STEP_MS, type ThingSpot, WORLD_SCALE } from "@t3-office/protocol";
import * as THREE from "three";
import { colliderAt, GRAVITY, type Launch, nearbyColliders, spotOf } from "./flight.ts";
import type { PlacingWorld } from "./placing.ts";
import type { RigidBody } from "./thing.ts";

const SUBSTEPS = 6;
const DT = FLIGHT_STEP_MS / 1000 / SUBSTEPS;
const LONGEST = 120;
const SETTLES_BELOW = 0.7;
const STILL = { speed: 0.25, spin: 0.7 } as const;
const PUSH_OUT = 0.4;
const DEEPEST = 0.25;
const TIRING = 1.4;
const TOUCH = 0.03;
const FURTHEST = 16;
const CELL = 0.08;
const CELLS_ACROSS = 100_000;
const UP = new THREE.Vector3(0, 1, 0);

export function tumble({ at, turn: start, velocity: push, spin: twist }: Launch, body: RigidBody, world: PlacingWorld): ThingSpot[] {
  const { centre, size: [w, h, d], corners, bounce, friction } = body;
  const colliders = nearbyColliders(world, at, FURTHEST);
  const turn = start.clone();
  const middle = new THREE.Vector3(...centre);
  const position = middle.clone().applyQuaternion(turn).add(at);
  const velocity = push.clone();
  const spin = twist.clone();
  const lightness = new THREE.Vector3(12 / (h * h + d * d), 12 / (w * w + d * d), 12 / (w * w + h * h));
  const points = corners.map((corner) => new THREE.Vector3(...corner).sub(middle));
  const [arm, speed, normal, sideways, change, inverse, step] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Quaternion(), new THREE.Quaternion()];

  const turnedBy = (impulse: THREE.Vector3) => change.crossVectors(arm, impulse).applyQuaternion(inverse).multiply(lightness).applyQuaternion(turn);
  const yielding = (direction: THREE.Vector3) => 1 + turnedBy(direction).cross(arm).dot(direction);
  const hit = (direction: THREE.Vector3, amount: number) => {
    speed.copy(direction).multiplyScalar(amount);
    velocity.add(speed);
    spin.add(turnedBy(speed));
  };
  const grounds = new Map<number, number>();
  const groundUnder = (x: number, y: number, z: number): number => {
    const cell = Math.round(x / CELL) * CELLS_ACROSS + Math.round(z / CELL);
    const known = grounds.get(cell);
    if (known !== undefined && known < y + DEEPEST) return known;
    const height = world.groundAt(x, z, y);
    grounds.set(cell, height);
    return height;
  };
  const strike = () => {
    speed.crossVectors(spin, arm).add(velocity);
    const into = speed.dot(normal);
    if (into >= 0) return;
    sideways.copy(speed).addScaledVector(normal, -into);
    const slide = sideways.length();
    const force = (-into * (into < -SETTLES_BELOW ? 1 + bounce : 1)) / yielding(normal);
    hit(normal, force);
    if (slide < 1e-3) return;
    sideways.divideScalar(-slide);
    hit(sideways, Math.min(friction * force, slide / yielding(sideways)));
  };

  const advance = (): boolean => {
    velocity.y -= GRAVITY * DT;
    position.addScaledVector(velocity, DT);
    const turning = spin.length();
    if (turning > 1e-4) turn.premultiply(step.setFromAxisAngle(change.copy(spin).divideScalar(turning), turning * DT)).normalize();
    inverse.copy(turn).invert();
    let deepest = 0;
    let isTouching = false;
    for (const point of points) {
      arm.copy(point).applyQuaternion(turn);
      const [x, y, z] = [position.x + arm.x, position.y + arm.y, position.z + arm.z];
      const depth = groundUnder(x, y, z) - y;
      if (depth > -TOUCH / 10) {
        isTouching = true;
        deepest = Math.max(deepest, Math.min(DEEPEST, depth));
        normal.copy(UP);
        strike();
      }
      const wall = colliderAt(colliders, x, y, z, TOUCH, normal);
      if (!wall) continue;
      strike();
      position.addScaledVector(normal, (TOUCH - distanceToCollider(wall, x / WORLD_SCALE, z / WORLD_SCALE) * WORLD_SCALE) * PUSH_OUT);
    }
    position.y += deepest * PUSH_OUT;
    if (isTouching) spin.multiplyScalar(1 - TIRING * DT);
    return isTouching;
  };

  const spot = () => spotOf(change.copy(middle).negate().applyQuaternion(turn).add(position), turn);
  const spots = [spot()];
  while (spots.length < LONGEST) {
    let isTouching = false;
    for (let i = 0; i < SUBSTEPS; i += 1) isTouching = advance() || isTouching;
    spots.push(spot());
    if (isTouching && velocity.length() < STILL.speed && spin.length() < STILL.spin) break;
  }
  return spots;
}
