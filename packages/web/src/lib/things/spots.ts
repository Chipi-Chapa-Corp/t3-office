import { type Collider, createCollider, raiseCollider, type SolidShape, type ThingSpot, UNDER_THE_STREET, WORLD_SCALE } from "@t3-office/protocol";
import * as THREE from "three";
import { type SolidProp, WORLD_SOLIDS } from "../world/solids.generated.ts";
import type { Vec } from "../world/sculptor.ts";
import { AT_REST, type RigidBody, type ThingRest, type ThingSpec } from "./thing.ts";

const TILT = new THREE.Euler(0, 0, 0, "YXZ");
const turn = new THREE.Quaternion();
const corner = new THREE.Vector3();
const facing = new THREE.Vector3();

export interface Stance {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly yaw: number;
  readonly pitch: number;
}

export function matrixOf({ at, turn: [x, y, z, w] }: ThingSpot, target = new THREE.Matrix4()): THREE.Matrix4 {
  return target.makeRotationFromQuaternion(turn.set(x, y, z, w)).setPosition(...at);
}

export function restOn({ roll, lift }: ThingRest, { x, y, z, yaw, pitch }: Stance): ThingSpot {
  turn.setFromEuler(TILT.set(pitch, yaw, roll));
  return { at: [x, y + lift, z], turn: [turn.x, turn.y, turn.z, turn.w] };
}

export function restingAs({ turn: [x, y, z, w] }: ThingSpot, { rests, leaning = [] }: ThingSpec): ThingRest {
  const roll = TILT.setFromQuaternion(turn.set(x, y, z, w)).z;
  return [rests.put, ...leaning.map(({ rest }) => rest), ...rests.fallen].reduce((best, rest) => (Math.abs(rest.roll - roll) < Math.abs(best.roll - roll) ? rest : best));
}

export function boxCorners([x, y, z]: Vec, [w, h, d]: Vec): Vec[] {
  return [-0.5, 0.5].flatMap((i) => [-0.5, 0.5].flatMap((j) => [-0.5, 0.5].map((k): Vec => [x + i * w, y + j * h, z + k * d])));
}

export function boxBody(centre: Vec, size: Vec, bounce: number, friction: number): RigidBody {
  return { type: "rigid", centre, size, corners: boxCorners(centre, size), bounce, friction, sparks: false };
}

export function onItsSide(right: number, left = right): ThingRest[] {
  return [left, right].map((lift, i) => ({ roll: (i - 0.5) * Math.PI, lift, motion: AT_REST }));
}

function collideBox({ x, z, halfW, halfD, round: rim, bottom, top }: SolidShape, spot: ThingSpot, yaw: number): Collider {
  const [ox, oy, oz] = spot.at;
  const [sin, cos] = [Math.sin(yaw), Math.cos(yaw)];
  const low = [Infinity, Infinity];
  const high = [-Infinity, -Infinity];
  let height = 0;
  const [sx, sy, sz, sw] = spot.turn;
  turn.set(sx, sy, sz, sw);
  for (let i = 0; i < 8; i += 1) {
    corner.set(x + (i & 1 ? 1 : -1) * (halfW + rim), i & 2 ? top : bottom, z + (i & 4 ? 1 : -1) * (halfD + rim)).applyQuaternion(turn);
    const across = [corner.x * cos - corner.z * sin, corner.x * sin + corner.z * cos] as const;
    across.forEach((value, axis) => {
      low[axis] = Math.min(low[axis]!, value);
      high[axis] = Math.max(high[axis]!, value);
    });
    height = Math.max(height, corner.y);
  }
  const [w, d] = [(low[0]! + high[0]!) / 2, (low[1]! + high[1]!) / 2];
  const solid = createCollider(
    (ox + w * cos + d * sin) / WORLD_SCALE,
    (oz - w * sin + d * cos) / WORLD_SCALE,
    (high[0]! - low[0]!) / 2 / WORLD_SCALE,
    (high[1]! - low[1]!) / 2 / WORLD_SCALE,
    height,
    yaw,
  );
  return raiseCollider(solid, oy < UNDER_THE_STREET ? oy : Math.max(0, oy));
}

export function collideThing({ model, shapes = WORLD_SOLIDS[model as SolidProp] }: Pick<ThingSpec, "model" | "shapes">, spot: ThingSpot): Collider[] {
  const [x, y, z, w] = spot.turn;
  facing.set(0, 0, 1).applyQuaternion(turn.set(x, y, z, w));
  const yaw = Math.atan2(facing.x, facing.z);
  return shapes.map((shape) => collideBox(shape, spot, yaw));
}

export function reachAlong({ cos, sin, halfW, halfH, round: rim }: Collider, x: number, y: number): number {
  return halfW * Math.abs(x * cos - y * sin) + halfH * Math.abs(x * sin + y * cos) + rim;
}

export function overlap(a: Collider, b: Collider): boolean {
  const [dx, dy] = [b.x - a.x, b.y - a.y];
  if (Math.abs(dx) >= a.reachX + b.reachX || Math.abs(dy) >= a.reachY + b.reachY) return false;
  const distance = Math.hypot(dx, dy);
  if (distance === 0) return true;
  return [
    [a.cos, -a.sin],
    [a.sin, a.cos],
    [b.cos, -b.sin],
    [b.sin, b.cos],
    [dx / distance, dy / distance],
  ].every(([x, y]) => Math.abs(dx * x! + dy * y!) < reachAlong(a, x!, y!) + reachAlong(b, x!, y!));
}
