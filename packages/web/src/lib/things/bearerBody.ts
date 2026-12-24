import * as THREE from "three";
import { type GaitBody, type Leg, measureLeg } from "../gait3d.ts";

export const STRETCHED = 0.995;

export interface Arm {
  readonly shoulder: THREE.Object3D;
  readonly elbow: THREE.Object3D;
  readonly wrist: THREE.Object3D;
  readonly hand: THREE.Object3D;
  readonly fingers: THREE.Object3D;
  readonly thumb: THREE.Object3D;
}

export interface Grasp {
  readonly at: THREE.Vector3;
  readonly palm: THREE.Vector3;
  readonly fingers: THREE.Vector3 | null;
}

export interface Girth {
  readonly aside: number;
  readonly ahead: number;
  readonly behind: number;
  readonly hem: number;
}

export interface BearerBody {
  readonly gait: GaitBody;
  readonly legs: readonly [Leg, Leg];
  readonly arms: readonly [right: Arm, left: Arm];
  readonly scale: number;
  readonly girth: Girth;
}

const FULL_FOLD = 1.9;
const THUMB_FOLD = 0.7;
const PALM_DEPTH = 0.0085;
const ELBOWS_OUT = 0.35;
const ELBOW_FOLLOWS = 1.2;
const WIDEST_SWIVEL = 1.3;
const FURTHEST_BEND = 1.15;
const PASSES = 2;
const ABOVE_THE_CHEST = 1.42;
const BY_THE_WAIST = 1.15;
const NEAR_THE_SPINE = 0.1;
const HEAD = { middle: 0.13, reach: 0.32 } as const;

const measured = new THREE.Vector3();
const bent = new THREE.Vector3();
const [straight, forearm, axis, facing, wished, crossed, along, pointing, across, back, spot] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
const [swivel, turned, laid, unbent] = [new THREE.Quaternion(), new THREE.Quaternion(), new THREE.Quaternion(), new THREE.Quaternion()];
const axes = new THREE.Matrix4();

export function measureBearer(gait: GaitBody, arms: BearerBody["arms"], girth: Girth): BearerBody {
  return { gait, legs: [measureLeg(gait.legs[0]), measureLeg(gait.legs[1])], arms, scale: gait.bodyPivot.getWorldScale(measured).y, girth };
}

export function isInsideHead({ gait, scale }: BearerBody, spot: THREE.Vector3): boolean {
  return gait.head.localToWorld(measured.set(0, HEAD.middle, 0)).distanceTo(spot) < HEAD.reach * scale;
}

export function showHead({ gait }: BearerBody, isShown: boolean): void {
  gait.head.visible = isShown;
}

export function makeRoom({ aside, ahead, hem }: Girth, spot: THREE.Vector3): THREE.Vector3 {
  const share = THREE.MathUtils.smoothstep(ABOVE_THE_CHEST - spot.y, 0, 0.12) / Math.max(NEAR_THE_SPINE, Math.hypot(spot.x, spot.z));
  const flare = hem * THREE.MathUtils.smoothstep(BY_THE_WAIST - spot.y, 0, 0.3);
  spot.x += spot.x * share * (aside + flare);
  spot.z += spot.z * share * (ahead + flare);
  return spot;
}

export function reachWithArm({ shoulder, elbow, wrist, hand }: Arm, spot: THREE.Vector3, outwards: number, fore = straight.addVectors(wrist.position, hand.position)): void {
  const upper = elbow.position;
  const [a, b] = [Math.hypot(upper.y, upper.z), Math.hypot(fore.y, fore.z)];
  const distance = Math.min(spot.length(), (a + b) * STRETCHED);
  const between = Math.acos(THREE.MathUtils.clamp((distance * distance - a * a - b * b) / (2 * a * b), -1, 1));
  const bend = between - Math.atan2(fore.z, -fore.y) + Math.atan2(upper.z, -upper.y);
  elbow.rotation.set(-bend, 0, 0);
  bent.copy(fore).applyEuler(elbow.rotation).add(upper).normalize();
  spot.normalize();
  shoulder.quaternion.setFromUnitVectors(bent, spot).premultiply(swivel.setFromAxisAngle(spot, outwards));
}

function turnAlong(from: THREE.Vector3, to: THREE.Vector3, axis: THREE.Vector3): number {
  return Math.atan2(crossed.crossVectors(from.projectOnPlane(axis), to.projectOnPlane(axis)).dot(axis), from.dot(to));
}

export function turnPalm({ shoulder, elbow, wrist, hand }: Arm, side: -1 | 1, palm: THREE.Vector3, fore = straight.addVectors(wrist.position, hand.position)): void {
  turned.multiplyQuaternions(shoulder.quaternion, elbow.quaternion);
  forearm.copy(fore).normalize();
  axis.copy(forearm).applyQuaternion(turned);
  const angle = turnAlong(facing.set(-side, 0, 0).applyQuaternion(turned), wished.copy(palm), axis);
  elbow.quaternion.multiply(turned.setFromAxisAngle(forearm, angle));
}

export function graspWithArm(arm: Arm, side: -1 | 1, { at, palm, fingers }: Grasp): void {
  const { shoulder, elbow, wrist, hand } = arm;
  reachWithArm(arm, spot.copy(at), side * ELBOWS_OUT);
  for (let pass = 0; pass < PASSES; pass += 1) {
    along.copy(elbow.position).applyQuaternion(shoulder.quaternion);
    pointing.copy(fingers ?? wished.copy(at).sub(along)).projectOnPlane(palm).normalize();
    axes.makeBasis(across.copy(palm).multiplyScalar(-side), back.copy(pointing).negate(), crossed.crossVectors(palm, pointing).multiplyScalar(side));
    laid.setFromRotationMatrix(axes);
    spot.copy(at).addScaledVector(palm, -PALM_DEPTH).sub(wished.copy(hand.position).applyQuaternion(laid));
    reachWithArm(arm, spot, side * ELBOWS_OUT, wrist.position);
    along.copy(elbow.position).applyQuaternion(shoulder.quaternion);
    wished.copy(along).projectOnPlane(spot).normalize().addScaledVector(pointing, -ELBOW_FOLLOWS);
    shoulder.quaternion.premultiply(swivel.setFromAxisAngle(spot, THREE.MathUtils.clamp(turnAlong(along, wished, spot), -WIDEST_SWIVEL, WIDEST_SWIVEL)));
  }
  turnPalm(arm, side, palm, wrist.position);
  wrist.quaternion.multiplyQuaternions(shoulder.quaternion, elbow.quaternion).invert().multiply(laid);
  const bentBy = wrist.quaternion.angleTo(unbent);
  if (bentBy > FURTHEST_BEND) wrist.quaternion.slerp(unbent, 1 - FURTHEST_BEND / bentBy);
}

export function foldFingers({ fingers, thumb }: Arm, side: -1 | 1, fold: number): void {
  fingers.rotation.z = -side * fold * FULL_FOLD;
  thumb.rotation.z = -side * fold * THUMB_FOLD;
}
