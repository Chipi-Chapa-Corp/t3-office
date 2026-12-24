import * as THREE from "three";
import { type Arm, type BearerBody, reachWithArm } from "../things/bearerBody.ts";
import type { Vec } from "../world/sculptor.ts";
import type { Side } from "./anatomy.ts";

export interface ArmPose {
  readonly on: "spine" | "head";
  readonly at: Vec;
  readonly elbowOut: number;
  readonly palm: Vec | null;
  readonly fold: number;
  readonly thumb: number;
}

export const RELAXED = { on: "spine", palm: null, fold: 0, thumb: 0 } as const;

const FULL_FOLD = 1.9;
const THUMB_OUT = 0.7;
const THUMB_GROWS = 0.6;
const EYES_AT = 1.6;
const IN_SIGHT = { across: 0.75, furthest: 0.32, lowest: -0.15, highest: 0.1, nearest: 0.42 } as const;

const spot = new THREE.Vector3();
const turned = new THREE.Quaternion();
const [forearm, along, facing, wanted, across] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
const own = { shoulder: new THREE.Quaternion(), elbow: new THREE.Quaternion() };
const { clamp } = THREE.MathUtils;

function turnPalm({ shoulder, elbow, hand }: Arm, side: Side, palm: Vec): void {
  turned.multiplyQuaternions(shoulder.quaternion, elbow.quaternion);
  forearm.copy(hand.position).normalize();
  along.copy(forearm).applyQuaternion(turned);
  facing.set(-side, 0, 0).applyQuaternion(turned).projectOnPlane(along);
  wanted.set(...palm).projectOnPlane(along);
  const angle = Math.atan2(across.crossVectors(facing, wanted).dot(along), facing.dot(wanted));
  elbow.quaternion.multiply(turned.setFromAxisAngle(forearm, angle));
}

function beforeTheEyes([x, y, z]: Vec, view: THREE.Matrix4, scale: number): THREE.Vector3 {
  const { across, furthest, lowest, highest, nearest } = IN_SIGHT;
  return spot.set(clamp(x * across, -furthest, furthest), clamp(y - EYES_AT, lowest, highest), Math.max(z, nearest)).multiplyScalar(scale).applyMatrix4(view);
}

export function poseArm({ arms, gait, scale }: BearerBody, side: Side, { on, at, elbowOut, palm, fold, thumb }: ArmPose, share: number, view: THREE.Matrix4 | null): void {
  const arm: Arm = arms[side < 0 ? 0 : 1];
  const { shoulder, elbow } = arm;
  own.shoulder.copy(shoulder.quaternion);
  own.elbow.copy(elbow.quaternion);
  gait[on].updateWorldMatrix(true, false);
  shoulder.parent!.updateWorldMatrix(true, false);
  if (view) beforeTheEyes(at, view, scale);
  else gait[on].localToWorld(spot.set(...at));
  shoulder.parent!.worldToLocal(spot).sub(shoulder.position);
  reachWithArm(arm, spot, side * elbowOut);
  if (palm) turnPalm(arm, side, palm);
  shoulder.quaternion.copy(own.shoulder.slerp(shoulder.quaternion, share));
  elbow.quaternion.copy(own.elbow.slerp(elbow.quaternion, share));
  arm.fingers.rotation.z = -side * fold * FULL_FOLD * share;
  arm.thumb.rotation.x = -thumb * THUMB_OUT * share;
  arm.thumb.scale.setScalar(1 + thumb * THUMB_GROWS * share);
}

export function relaxFingers({ arms }: BearerBody): void {
  for (const { fingers, thumb } of arms) {
    [fingers.rotation.z, thumb.rotation.x] = [0, 0];
    thumb.scale.setScalar(1);
  }
}
