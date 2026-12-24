import * as THREE from "three";
import type { Skeleton } from "../../people/skeleton.ts";
import { armAt, SWING } from "./swing.ts";

const CARRIED = { shoulder: -0.92, inward: 0.3, elbow: -1.2 } as const;
const SETTLES = 0.16;
const FOLLOWS = 0.35;
const BELOW_THE_HAND = 0.07;
const { smoothstep, lerp } = THREE.MathUtils;
const [right, left] = [new THREE.Vector3(), new THREE.Vector3()];

export const SWING_ENDS = SWING.until + FOLLOWS;

export function bendBowler({ spine, leftArm, rightArm, leftElbow, rightElbow }: Skeleton, second: number | null): void {
  const swinging = second === null ? 0 : smoothstep(second, 0, SETTLES) * (1 - smoothstep(second, SWING.until, SWING_ENDS));
  const arm = second === null ? 0 : -armAt(second);
  const isLetGo = second !== null && second > SWING.until;
  const { shoulder, inward, elbow } = isLetGo ? { shoulder: 0, inward: 0, elbow: 0 } : CARRIED;
  rightArm.rotation.set(lerp(shoulder, arm, swinging), 0, lerp(-inward, 0, swinging));
  rightElbow.rotation.set(lerp(elbow, -0.06, swinging), 0, 0);
  leftArm.rotation.set(lerp(shoulder, -0.45, swinging), 0, lerp(inward, -1.05, swinging));
  leftElbow.rotation.set(lerp(elbow, -0.2, swinging), 0, 0);
  spine.rotation.x = 0.42 * swinging;
}

export function ballInHands({ leftHand, rightHand }: Skeleton, second: number | null, into: THREE.Vector3): THREE.Vector3 {
  rightHand.updateWorldMatrix(true, false);
  leftHand.updateWorldMatrix(true, false);
  rightHand.getWorldPosition(right);
  leftHand.getWorldPosition(left);
  const alone = second === null ? 0 : smoothstep(second, 0, SETTLES);
  into.lerpVectors(left, right, lerp(0.5, 1, alone));
  into.y -= BELOW_THE_HAND * alone;
  return into;
}
