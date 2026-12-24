import type * as THREE from "three";
import { BODY_SLAB, type Collider, type OfficeLayout, WORLD_SCALE, distanceToCollider } from "@t3-office/protocol";
import { STEP_UP_HEIGHT, resolveCircleCollisions } from "./collisions.ts";
import { HIP_LOCAL_Y, HIP_ON_FLOOR } from "./janitorKnockout3d.ts";
import { movePlayer } from "./playerMotion.ts";

const FALL_SECONDS = 0.3;
const SOMERSAULT_SECONDS = 0.55;
export const GET_UP_MS = 350;
export const BODY_REACH = 0.8 / WORLD_SCALE;
export const BODY_END_RADIUS = 0.24 / WORLD_SCALE;
const NUDGE_SPEED = 3 / WORLD_SCALE;
const WEDGED_TURN_SPEED = 2.4;

export interface LyingBody {
  readonly x: number;
  readonly y: number;
  readonly angle: number;
}

export function stepFallen(fallen: number, stunLeftMs: number, fallsForward: boolean, dt: number): number {
  return stunLeftMs > GET_UP_MS ? Math.min(1, fallen + dt / (fallsForward ? SOMERSAULT_SECONDS : FALL_SECONDS)) : Math.max(0, fallen - dt / FALL_SECONDS);
}

export function getFallYaw(vx: number, vz: number, fallsForward: boolean): number {
  return fallsForward ? Math.atan2(vx, vz) : Math.atan2(-vx, -vz);
}

function somersault({ rotation, position }: THREE.Object3D, share: number): void {
  rotation.x += (Math.PI * 1.5 - rotation.x) * share;
  const hipY = position.y + HIP_LOCAL_Y;
  const reach = -HIP_LOCAL_Y * Math.sin(rotation.x);
  position.set(
    Math.sin(rotation.y) * reach,
    hipY + (HIP_ON_FLOOR - hipY) * share - HIP_LOCAL_Y * Math.cos(rotation.x),
    Math.cos(rotation.y) * reach,
  );
}

export function layDown(bodyPivot: THREE.Object3D, fallen: number, isSomersault: boolean): void {
  if (isSomersault) return somersault(bodyPivot, fallen);
  const share = fallen * fallen * (3 - 2 * fallen);
  const tilt = (share * Math.PI) / 2;
  const reach = HIP_LOCAL_Y * Math.sin(tilt);
  const { rotation, position } = bodyPivot;
  rotation.x += (-Math.PI / 2 - rotation.x) * share;
  position.set(
    position.x * (1 - share) + Math.sin(rotation.y) * reach,
    position.y + (HIP_ON_FLOOR - position.y) * share,
    position.z * (1 - share) + Math.cos(rotation.y) * reach,
  );
}

export function makeRoomForBody(
  body: LyingBody,
  colliders: readonly Collider[],
  layout: OfficeLayout,
  elevation: number,
  dt: number,
): LyingBody {
  const pushes = [-BODY_REACH, BODY_REACH].map((reach) => {
    const x = body.x + Math.sin(body.angle) * reach;
    const y = body.y + Math.cos(body.angle) * reach;
    const freed = resolveCircleCollisions(x, y, BODY_END_RADIUS, colliders, elevation - STEP_UP_HEIGHT);
    const isBlocked = colliders.some(
      (collider) => collider.top > elevation && collider.bottom < elevation + BODY_SLAB.to && distanceToCollider(collider, x, y) < BODY_END_RADIUS - 0.01,
    );
    return { x: freed.x - x, y: freed.y - y, isBlocked };
  });
  const blockedEnds = pushes.filter(({ isBlocked }) => isBlocked).length;
  if (blockedEnds === 0) return body;
  const pushX = pushes[0]!.x + pushes[1]!.x;
  const pushY = pushes[0]!.y + pushes[1]!.y;
  const push = Math.hypot(pushX, pushY);
  const share = Math.min(1, (NUDGE_SPEED * dt) / Math.max(1, push));
  const target = { x: body.x + pushX * share, y: body.y + pushY * share };
  const { x, y } = movePlayer(body, target, colliders, layout, elevation);
  const isWedged = blockedEnds === 2 || push < 0.01 || Math.hypot(x - target.x, y - target.y) > 0.01;
  return { x, y, angle: body.angle + (isWedged ? WEDGED_TURN_SPEED * dt : 0) };
}
