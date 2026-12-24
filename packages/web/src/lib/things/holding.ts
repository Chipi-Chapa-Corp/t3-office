import * as THREE from "three";
import { turnAbout } from "../bodySway3d.ts";
import type { Vec } from "../world/sculptor.ts";
import { type Arm, type BearerBody, STRETCHED, foldFingers, graspWithArm, makeRoom, reachWithArm } from "./bearerBody.ts";
import type { Grip, Hold, Pose } from "./thing.ts";

const ELBOWS_OUT = 0.35;
const HAND_GIVES = 0.03;
const WIDEST_REACH = 0.85;
const SETTLED = 0.999;
const SIDES = [-1, 1] as const;

const frame = new THREE.Matrix4();
const scaling = new THREE.Vector3();
const from = { at: new THREE.Vector3(), turn: new THREE.Quaternion() };
const to = { at: new THREE.Vector3(), turn: new THREE.Quaternion() };
const angles = new THREE.Euler();
const grip = new THREE.Vector3();
const held = { at: new THREE.Vector3(), palm: new THREE.Vector3(), fingers: new THREE.Vector3() };
const swing = { shoulder: new THREE.Quaternion(), elbow: new THREE.Quaternion(), wrist: new THREE.Quaternion() };
const intoSpine = new THREE.Matrix4();

function read({ at, turn }: Pose, target: typeof from): typeof from {
  target.at.set(...at);
  target.turn.setFromEuler(angles.set(...turn, "YXZ"));
  return target;
}

function mix(a: Pose, b: Pose, share: number, target: THREE.Matrix4): THREE.Matrix4 {
  const start = read(a, from);
  if (a === b) return target.makeRotationFromQuaternion(start.turn).setPosition(start.at);
  const end = read(b, to);
  return target.makeRotationFromQuaternion(start.turn.slerp(end.turn, share)).setPosition(start.at.lerp(end.at, share));
}

export function frameOf(joint: THREE.Object3D, scale: number): THREE.Matrix4 {
  joint.updateWorldMatrix(true, false);
  return frame.copy(joint.matrixWorld).scale(scaling.setScalar(1 / scale));
}

export function reachTo(arm: Arm, spot: THREE.Vector3, share: number, side: -1 | 1): void {
  swing.shoulder.copy(arm.shoulder.quaternion);
  swing.elbow.copy(arm.elbow.quaternion);
  arm.shoulder.parent!.updateWorldMatrix(true, false);
  arm.shoulder.parent!.worldToLocal(grip.copy(spot)).sub(arm.shoulder.position);
  reachWithArm(arm, grip, side * ELBOWS_OUT);
  arm.shoulder.quaternion.copy(swing.shoulder.slerp(arm.shoulder.quaternion, share));
  arm.elbow.quaternion.copy(swing.elbow.slerp(arm.elbow.quaternion, share));
}

export function grasp(body: BearerBody, side: -1 | 1, thing: THREE.Matrix4, { at, palm, fingers, fold }: Grip, share: number): void {
  const arm = body.arms[side < 0 ? 0 : 1];
  const { shoulder, elbow, wrist } = arm;
  for (const joint of ["shoulder", "elbow", "wrist"] as const) swing[joint].copy(arm[joint].quaternion);
  shoulder.parent!.updateWorldMatrix(true, false);
  intoSpine.copy(shoulder.parent!.matrixWorld).invert().multiply(thing);
  held.at.set(...at).applyMatrix4(intoSpine).sub(shoulder.position);
  held.palm.set(...palm).transformDirection(intoSpine);
  graspWithArm(arm, side, { at: held.at, palm: held.palm, fingers: fingers && held.fingers.set(...fingers).transformDirection(intoSpine) });
  shoulder.quaternion.copy(swing.shoulder.slerp(shoulder.quaternion, share));
  elbow.quaternion.copy(swing.elbow.slerp(elbow.quaternion, share));
  wrist.quaternion.copy(swing.wrist.slerp(wrist.quaternion, share));
  foldFingers(arm, side, fold * share);
}

function between(a: Vec, b: Vec, share: number): Vec {
  return [THREE.MathUtils.lerp(a[0], b[0], share), THREE.MathUtils.lerp(a[1], b[1], share), THREE.MathUtils.lerp(a[2], b[2], share)];
}

function mixGrips(a: Grip, b: Grip, share: number): Grip {
  if (a === b) return a;
  const fingers = a.fingers && b.fingers ? between(a.fingers, b.fingers, share) : share < 0.5 ? a.fingers : b.fingers;
  return { at: between(a.at, b.at, share), palm: between(a.palm, b.palm, share), fingers, fold: THREE.MathUtils.lerp(a.fold, b.fold, share) };
}

function reachFor(body: BearerBody, thing: THREE.Matrix4, hold: Hold["hands"], used: Hold["hands"], share: number, grasped: number): void {
  SIDES.forEach((side, i) => {
    const [a, b] = [hold[i]!, used[i]!];
    const weight = grasped * ((a ? 1 - share : 0) + (b ? share : 0));
    if (weight > 0) grasp(body, side, thing, a && b ? mixGrips(a, b, share) : (a ?? b)!, weight);
  });
}

export interface Landing {
  readonly from: THREE.Matrix4;
  readonly share: number;
}

function settle({ from: start, share }: Landing, target: THREE.Matrix4): void {
  start.decompose(from.at, from.turn, scaling);
  target.decompose(to.at, to.turn, scaling);
  target.makeRotationFromQuaternion(from.turn.slerp(to.turn, Math.min(1, share))).setPosition(from.at.lerp(to.at, share));
}

function bringWithinReach({ arms, scale, gait: { spine } }: BearerBody, thing: THREE.Matrix4, hands: Hold["hands"], share: number): void {
  hands.forEach((grip, i) => {
    if (!grip) return;
    const { shoulder, elbow, wrist } = arms[i]!;
    held.palm.copy(shoulder.position).applyMatrix4(spine.matrixWorld);
    const longest = ((elbow.position.length() + wrist.position.length()) * STRETCHED + HAND_GIVES) * scale;
    held.at.set(...grip.at).applyMatrix4(thing).sub(held.palm);
    const aside = Math.min(1, (longest * WIDEST_REACH) / Math.hypot(held.at.x, held.at.z));
    const down = Math.sqrt(longest ** 2 - (held.at.x ** 2 + held.at.z ** 2) * aside ** 2);
    held.palm.set(held.at.x * aside, THREE.MathUtils.clamp(held.at.y, -down, down), held.at.z * aside).sub(held.at);
    thing.setPosition(held.fingers.setFromMatrixPosition(thing).addScaledVector(held.palm, share));
  });
}

export function holdThing(body: BearerBody, carried: Hold, raised: Hold, share: number, grasped: number, view: THREE.Matrix4 | null, landing: Landing | null, keepOut: (held: THREE.Matrix4, hold: Hold) => void, target: THREE.Matrix4): void {
  const { spine, neck, head } = body.gait;
  const [hold, used] = [share > SETTLED ? raised : carried, share < 1 - SETTLED ? carried : raised];
  turnAbout(neck, head.position.y, THREE.MathUtils.lerp(hold.gaze, used.gaze, share) * grasped, 0, 0);
  if (view) mix(hold.view, used.view, share, target).premultiply(view);
  else {
    mix(hold, used, share, target);
    keepOut(target, share < 0.5 ? hold : used);
    target.setPosition(makeRoom(body.girth, held.at.setFromMatrixPosition(target)));
    target.premultiply(frameOf(spine, body.scale));
    bringWithinReach(body, target, hold.hands, hold === used ? 1 : 1 - share);
    if (hold !== used) bringWithinReach(body, target, used.hands, share);
  }
  if (landing) settle(landing, target);
  const handsOf = ({ hands, view: { hands: seen = hands } }: Hold) => (view ? seen : hands);
  reachFor(body, target, handsOf(hold), handsOf(used), share, grasped);
}

export function wearThing(body: BearerBody, on: Pose, target: THREE.Matrix4): void {
  mix(on, on, 0, target).premultiply(frameOf(body.gait.head, body.scale));
}
