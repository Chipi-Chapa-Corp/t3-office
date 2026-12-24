import * as THREE from "three";
import { turnAbout } from "../bodySway3d.ts";
import type { Skeleton } from "../people/skeleton.ts";
import { HIP } from "../sitting3d.ts";
import { type BearerBody, reachWithArm } from "../things/bearerBody.ts";
import type { Motor } from "./motor.ts";
import { type Helm, HELM_PER_STEER } from "./models.ts";

const HANDS_AT = 1.15;
const HANDS_FOLLOW = 0.95;
const ELBOWS_OUT = 0.35;
const LEVEL_HEAD = 0.85;
const LOOKS_INTO_BEND = 0.5;
const PALM = 0.03;
const EYE = { up: 0.84, back: 0.13 } as const;
const SIDES = [-1, 1] as const;

const reclined = new THREE.Quaternion();
const facing = new THREE.Quaternion();
const hips = new THREE.Vector3();
const lift = new THREE.Vector3();
const target = new THREE.Vector3();
const wheel = new THREE.Matrix4();
const undo = new THREE.Matrix4();
const RIGHT = new THREE.Vector3(1, 0, 0);

export function placeHelm(body: THREE.Matrix4, { ahead, side, up, tilt }: Helm, into: THREE.Matrix4): THREE.Matrix4 {
  return into.makeRotationX(tilt).setPosition(side, up, ahead).premultiply(body);
}

export function sitAboard({ body, steer, model: { places, helm } }: Motor, index: number, { body: pivot, spine, neck, head }: Skeleton, bearer: BearerBody): void {
  const { side, hip, ahead, posture } = places[index]!;
  const { scale, gait: { root } } = bearer;
  facing.setFromRotationMatrix(body);
  pivot.quaternion.copy(facing).multiply(reclined.setFromAxisAngle(RIGHT, posture.back));
  hips.set(side, hip, ahead).applyMatrix4(body).sub(root.position).divideScalar(scale);
  pivot.position.copy(hips).sub(lift.set(0, HIP, 0).applyQuaternion(pivot.quaternion));
  turnAbout(neck, head.position.y, -posture.back * LEVEL_HEAD, index === 0 ? steer * LOOKS_INTO_BEND : 0, 0);
  if (index !== 0) return;
  placeHelm(body, helm, wheel);
  root.updateWorldMatrix(true, true);
  undo.copy(spine.matrixWorld).invert();
  const turned = THREE.MathUtils.clamp(steer * HELM_PER_STEER, -HANDS_FOLLOW, HANDS_FOLLOW);
  SIDES.forEach((hand, i) => {
    const angle = -hand * HANDS_AT - turned;
    target.set(-Math.sin(angle) * helm.radius, PALM, Math.cos(angle) * helm.radius).applyMatrix4(wheel).applyMatrix4(undo);
    const arm = bearer.arms[i]!;
    reachWithArm(arm, target.sub(arm.shoulder.position), hand * ELBOWS_OUT);
  });
}

export function eyeAboard({ body, model: { places } }: Motor, index: number, into: THREE.Vector3): THREE.Vector3 {
  const { side, hip, ahead } = places[index]!;
  return into.set(side, hip + EYE.up, ahead - EYE.back).applyMatrix4(body);
}
