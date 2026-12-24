import * as THREE from "three";
import type { Skeleton } from "../../people/skeleton.ts";
import { armAt, SWING } from "./swing.ts";

const CARRIED = { shoulder: -0.92, inward: 0.3, elbow: -1.2 } as const;
const LEAN = { hips: 0.42, back: 0.12 } as const;
const SETTLES = 0.16;
const FOLLOWS = 0.35;
const BELOW_THE_HAND = 0.07;
const ACROSS = new THREE.Vector3(1, 0, 0);
const UP = new THREE.Vector3(0, 1, 0);
const { smoothstep, lerp } = THREE.MathUtils;
const [right, left, shift] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
const upright = new THREE.Quaternion();

export const SWING_ENDS = SWING.until + FOLLOWS;

function leanFromTheHips({ body, spine, leftLeg, rightLeg }: Skeleton, share: number): void {
  const [lean, hip] = [LEAN.hips * share, leftLeg.position.y];
  body.rotation.x = lean;
  body.position.add(shift.set(0, hip * (1 - Math.cos(lean)), -hip * Math.sin(lean)).applyAxisAngle(UP, body.rotation.y));
  upright.setFromAxisAngle(ACROSS, -lean);
  for (const leg of [leftLeg, rightLeg]) leg.quaternion.premultiply(upright);
  spine.rotation.x = LEAN.back * share;
}

export function bendBowler(skeleton: Skeleton, second: number | null): void {
  const { leftArm, rightArm, leftElbow, rightElbow } = skeleton;
  const swinging = second === null ? 0 : smoothstep(second, 0, SETTLES) * (1 - smoothstep(second, SWING.until, SWING_ENDS));
  const arm = second === null ? 0 : -armAt(second) - LEAN.hips - LEAN.back;
  const isLetGo = second !== null && second > SWING.until;
  const { shoulder, inward, elbow } = isLetGo ? { shoulder: 0, inward: 0, elbow: 0 } : CARRIED;
  rightArm.rotation.set(lerp(shoulder, arm, swinging), 0, lerp(-inward, 0, swinging));
  rightElbow.rotation.set(lerp(elbow, -0.06, swinging), 0, 0);
  leftArm.rotation.set(lerp(shoulder, -0.45, swinging), 0, lerp(inward, -1.05, swinging));
  leftElbow.rotation.set(lerp(elbow, -0.2, swinging), 0, 0);
  if (swinging > 0) leanFromTheHips(skeleton, swinging);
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
