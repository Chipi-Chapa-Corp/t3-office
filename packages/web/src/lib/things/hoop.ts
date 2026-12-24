import * as THREE from "three";
import type { Placement } from "../world/plan.ts";

export const RING = { radius: 0.26, tube: 0.025, height: 2.7, ahead: 0.34 } as const;
export const BOARD = { width: 1.8, height: 1.15, thickness: 0.07, middle: 3.1 } as const;
export const NET_LENGTH = 0.42;
const HOLDS_BACK = { aside: 14, falling: 20, fastest: 2.6, within: 0.8 } as const;

const UP = new THREE.Vector3(0, 1, 0);
const FACE = -RING.ahead + BOARD.thickness / 2;
const [LOWEST, HIGHEST] = [BOARD.middle - BOARD.height / 2 - RING.height, BOARD.middle + BOARD.height / 2 - RING.height];

const local = new THREE.Vector3();
const onRing = new THREE.Vector3();
const onBoard = new THREE.Vector3();

export interface Hoop {
  readonly ring: THREE.Vector3;
  readonly yaw: number;
}

export function hoopAt({ x, y, z, rotY }: Placement): Hoop {
  return { ring: new THREE.Vector3(x + Math.sin(rotY) * RING.ahead, y + RING.height, z + Math.cos(rotY) * RING.ahead), yaw: rotY };
}

export function touchHoop({ ring, yaw }: Hoop, at: THREE.Vector3, radius: number, normal: THREE.Vector3): number {
  local.copy(at).sub(ring).applyAxisAngle(UP, -yaw);
  onRing.set(local.x, 0, local.z + Number.EPSILON).setLength(RING.radius);
  onBoard.set(
    THREE.MathUtils.clamp(local.x, -BOARD.width / 2, BOARD.width / 2),
    THREE.MathUtils.clamp(local.y, LOWEST, HIGHEST),
    THREE.MathUtils.clamp(local.z, FACE - BOARD.thickness, FACE),
  );
  const inRing = radius + RING.tube - onRing.distanceTo(local);
  const inBoard = radius - onBoard.distanceTo(local);
  normal.copy(local).sub(inRing > inBoard ? onRing : onBoard).normalize().applyAxisAngle(UP, yaw);
  return Math.max(inRing, inBoard);
}

export function holdInNet({ ring }: Hoop, at: THREE.Vector3, velocity: THREE.Vector3, dt: number): void {
  const depth = ring.y - at.y;
  if (velocity.y > 0 || depth < 0 || depth > NET_LENGTH || Math.hypot(at.x - ring.x, at.z - ring.z) > RING.radius * HOLDS_BACK.within) return;
  const kept = Math.exp(-HOLDS_BACK.aside * dt);
  velocity.x *= kept;
  velocity.z *= kept;
  if (velocity.y < -HOLDS_BACK.fastest) velocity.y += (-HOLDS_BACK.fastest - velocity.y) * (1 - Math.exp(-HOLDS_BACK.falling * dt));
}
