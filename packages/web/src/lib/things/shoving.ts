import { WORLD_SCALE } from "@t3-office/protocol";
import type * as THREE from "three";
import { turnBetween } from "../gait3d.ts";
import type { BearerBody } from "./bearerBody.ts";
import { grasp } from "./holding.ts";
import { backRest } from "./kinds/officeChair.ts";
import type { Rolling } from "./skating.ts";

export const SHOVED_SPEED = 7.4;
const ARMS_LENGTH = 0.78;
const TAKES_HOLD = 1.2;
const BESIDE = 0.5;
const SLOWEST = 1;
const DRAWS_IN = 5;
const TURNS = 5;
const FACES_AWAY = 0.2;
const HOLDS_BACK = 1.5;
const FURTHEST_LEAD = 1.7;
const FOLLOWS_IN = 1 / 12;
const HANDS_APART = 0.15;
const SIDES = [-1, 1] as const;

export interface Runner {
  readonly x: number;
  readonly z: number;
  readonly yaw: number;
  readonly speed: number;
}

function seenFrom({ x, z, yaw }: Runner, chairX: number, chairZ: number): { readonly gap: number; readonly off: number } {
  const [aside, ahead, dx, dz] = [Math.sin(yaw), Math.cos(yaw), chairX - x, chairZ - z];
  return { gap: dx * aside + dz * ahead, off: dx * ahead - dz * aside };
}

export function isBehind(runner: Runner, { x, z }: { readonly x: number; readonly z: number }, chairYaw: number): boolean {
  const { gap, off } = seenFrom(runner, x, z);
  return runner.speed > SLOWEST && gap > 0 && gap < TAKES_HOLD && Math.abs(off) < BESIDE && Math.cos(turnBetween(runner.yaw, chairYaw)) > FACES_AWAY;
}

export function shove(body: Rolling, runners: Iterable<Runner>, dt: number): boolean {
  const [x, z] = [body.x * WORLD_SCALE, body.y * WORLD_SCALE];
  for (const runner of runners) {
    if (!isBehind(runner, { x, z }, body.angle)) continue;
    const { gap, off } = seenFrom(runner, x, z);
    const [aside, ahead] = [Math.sin(runner.yaw), Math.cos(runner.yaw)];
    const [along, across] = [Math.min(SHOVED_SPEED, runner.speed) + (ARMS_LENGTH - gap) * DRAWS_IN, -off * DRAWS_IN];
    if (along + HOLDS_BACK < (body.vx * aside + body.vy * ahead) * WORLD_SCALE) continue;
    body.angle += turnBetween(body.angle, runner.yaw) * (1 - Math.exp(-dt * TURNS));
    body.vx = (aside * along + ahead * across) / WORLD_SCALE;
    body.vy = (ahead * along - aside * across) / WORLD_SCALE;
    return true;
  }
  return false;
}

export function keepAhead(spot: THREE.Vector3, runners: Iterable<Runner>): void {
  for (const runner of runners) {
    const { gap, off } = seenFrom(runner, spot.x, spot.z);
    const lead = ARMS_LENGTH + runner.speed * FOLLOWS_IN - gap;
    if (runner.speed < SLOWEST || Math.abs(off) > BESIDE || lead <= 0 || lead > FURTHEST_LEAD) continue;
    spot.x += Math.sin(runner.yaw) * lead;
    spot.z += Math.cos(runner.yaw) * lead;
  }
}

export function graspBackRest(body: BearerBody, chair: THREE.Matrix4, share: number): void {
  for (const side of SIDES) grasp(body, side, chair, backRest(side * HANDS_APART), share);
}
