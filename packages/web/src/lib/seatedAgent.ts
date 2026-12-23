import type * as THREE from "three";
import type { SeatPlan } from "@t3-office/protocol";

export interface SittingBody {
  readonly root: THREE.Object3D;
  readonly leftLeg: THREE.Object3D | null;
  readonly rightLeg: THREE.Object3D | null;
}

export const SEATED_ARM_PITCH = -0.7;
export const TYPING_ARM_PITCH = -1.87;
export const MAX_SWIVEL = 0.32;

const SEAT_CONTACT = 0.29;
const LEG_PITCH = -1.6;
const HOP_HEIGHT = 0.22;
const HOP_SECONDS = 0.45;

export function approachSeat(seatedShare: number, target: 0 | 1, dt: number): number {
  const step = dt / HOP_SECONDS;
  return target > seatedShare ? Math.min(1, seatedShare + step) : Math.max(0, seatedShare - step);
}

export function poseAtSeat(
  { root, leftLeg, rightLeg }: SittingBody,
  seat: SeatPlan,
  { yaw, lean, seatedShare }: { readonly yaw: number; readonly lean: number; readonly seatedShare: number },
): void {
  const share = seatedShare * seatedShare * (3 - 2 * seatedShare);
  const contact = SEAT_CONTACT * root.scale.y;
  const forward = Math.sin(lean) * contact;
  const sitX = seat.x - Math.sin(yaw) * forward;
  const sitY = seat.top - Math.cos(lean) * contact;
  const sitZ = seat.z - Math.cos(yaw) * forward;
  root.position.set(
    seat.standX + (sitX - seat.standX) * share,
    sitY * share + Math.sin(Math.PI * share) * HOP_HEIGHT,
    seat.z + (sitZ - seat.z) * share,
  );
  root.rotation.set(lean * share, yaw, 0, "YXZ");
  for (const leg of [leftLeg, rightLeg]) {
    if (leg) leg.rotation.x = (LEG_PITCH - lean) * share;
  }
}
