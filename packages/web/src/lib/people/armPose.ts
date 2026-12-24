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
}

const FULL_FOLD = 1.9;

const spot = new THREE.Vector3();
const turned = new THREE.Quaternion();
const [forearm, along, facing, wanted, across] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
const own = { shoulder: new THREE.Quaternion(), elbow: new THREE.Quaternion() };

function turnPalm({ shoulder, elbow, hand }: Arm, side: Side, palm: Vec): void {
  turned.multiplyQuaternions(shoulder.quaternion, elbow.quaternion);
  forearm.copy(hand.position).normalize();
  along.copy(forearm).applyQuaternion(turned);
  facing.set(-side, 0, 0).applyQuaternion(turned).projectOnPlane(along);
  wanted.set(...palm).projectOnPlane(along);
  const angle = Math.atan2(across.crossVectors(facing, wanted).dot(along), facing.dot(wanted));
  elbow.quaternion.multiply(turned.setFromAxisAngle(forearm, angle));
}

export function poseArm({ arms, gait }: BearerBody, side: Side, { on, at, elbowOut, palm, fold }: ArmPose, share: number): void {
  const arm: Arm = arms[side < 0 ? 0 : 1];
  const { shoulder, elbow, fingers } = arm;
  own.shoulder.copy(shoulder.quaternion);
  own.elbow.copy(elbow.quaternion);
  gait[on].updateWorldMatrix(true, false);
  shoulder.parent!.updateWorldMatrix(true, false);
  shoulder.parent!.worldToLocal(gait[on].localToWorld(spot.set(...at))).sub(shoulder.position);
  reachWithArm(arm, spot, side * elbowOut);
  if (palm) turnPalm(arm, side, palm);
  shoulder.quaternion.copy(own.shoulder.slerp(shoulder.quaternion, share));
  elbow.quaternion.copy(own.elbow.slerp(elbow.quaternion, share));
  fingers.rotation.z = -side * fold * FULL_FOLD * share;
}

export function relaxFingers({ arms }: BearerBody): void {
  for (const { fingers } of arms) fingers.rotation.z = 0;
}
