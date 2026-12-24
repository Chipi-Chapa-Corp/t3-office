import * as THREE from "three";
import { turnAbout } from "../bodySway3d.ts";
import type { Vec } from "../world/sculptor.ts";
import { type BearerBody, reachWithArm } from "./bearerBody.ts";
import type { Hold, Pose } from "./thing.ts";

const ELBOWS_OUT = 0.35;
const SIDES = [-1, 1] as const;

const frame = new THREE.Matrix4();
const scaling = new THREE.Vector3();
const from = { at: new THREE.Vector3(), turn: new THREE.Quaternion() };
const to = { at: new THREE.Vector3(), turn: new THREE.Quaternion() };
const angles = new THREE.Euler();
const grip = new THREE.Vector3();
const swing = { shoulder: new THREE.Quaternion(), elbow: new THREE.Quaternion() };

function read({ at, turn }: Pose, target: typeof from): typeof from {
  target.at.set(...at);
  target.turn.setFromEuler(angles.set(...turn, "YXZ"));
  return target;
}

function mix(a: Pose, b: Pose, share: number, target: THREE.Matrix4): THREE.Matrix4 {
  const [start, end] = [read(a, from), read(b, to)];
  return target.makeRotationFromQuaternion(start.turn.slerp(end.turn, share)).setPosition(start.at.lerp(end.at, share));
}

export function frameOf(joint: THREE.Object3D, scale: number): THREE.Matrix4 {
  joint.updateWorldMatrix(true, false);
  return frame.copy(joint.matrixWorld).scale(scaling.setScalar(1 / scale));
}

function reachFor(body: BearerBody, thing: THREE.Matrix4, hold: Hold, used: Hold, share: number, grasp: number): void {
  SIDES.forEach((side, i) => {
    const [a, b] = [hold.hands[i]!, used.hands[i]!];
    const weight = grasp * ((a ? 1 - share : 0) + (b ? share : 0));
    if (weight === 0) return;
    const spot: Vec = a && b ? [0, 1, 2].map((axis) => THREE.MathUtils.lerp(a[axis]!, b[axis]!, share)) as [number, number, number] : (a ?? b)!;
    reachTowards(body.arms[i]!, side, grip.set(...spot).applyMatrix4(thing), weight);
  });
}

export function reachTowards(arm: BearerBody["arms"][number], side: number, spot: THREE.Vector3, weight: number): void {
  swing.shoulder.copy(arm.shoulder.quaternion);
  swing.elbow.copy(arm.elbow.quaternion);
  arm.shoulder.parent!.updateWorldMatrix(true, false);
  arm.shoulder.parent!.worldToLocal(spot).sub(arm.shoulder.position);
  reachWithArm(arm, spot, side * ELBOWS_OUT);
  arm.shoulder.quaternion.copy(swing.shoulder.slerp(arm.shoulder.quaternion, weight));
  arm.elbow.quaternion.copy(swing.elbow.slerp(arm.elbow.quaternion, weight));
}

export function holdThing(body: BearerBody, hold: Hold, used: Hold, share: number, grasp: number, view: THREE.Matrix4 | null, target: THREE.Matrix4): void {
  const { spine, neck, head } = body.gait;
  turnAbout(neck, head.position.y, THREE.MathUtils.lerp(hold.gaze, used.gaze, share) * grasp, 0, 0);
  if (view) mix(hold.view, used.view, share, target).premultiply(view);
  else mix(hold, used, share, target).premultiply(frameOf(spine, body.scale));
  reachFor(body, target, hold, used, share, grasp);
}

export function wearThing(body: BearerBody, on: Pose, target: THREE.Matrix4): void {
  mix(on, on, 0, target).premultiply(frameOf(body.gait.head, body.scale));
}
