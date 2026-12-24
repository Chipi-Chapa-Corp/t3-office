import * as THREE from "three";
import { type Look, decodeLook } from "@t3-office/protocol";
import type { GaitBody } from "../gait3d.ts";
import { type BearerBody, type Girth, measureBearer } from "../things/bearerBody.ts";
import { type Vec, mix } from "../world/sculptor.ts";
import { type Body, STATURES, WRIST_DROP, shapeBody } from "./anatomy.ts";
import { BONES, type Bone } from "./form.ts";
import { FOOTPRINT } from "./shoes.ts";
import { girthOf } from "./tailor.ts";

const JOINTS = BONES.length;
export const BONE_FLOATS = JOINTS * 12;

export interface Skeleton {
  readonly root: THREE.Object3D;
  readonly body: THREE.Object3D;
  readonly spine: THREE.Object3D;
  readonly neck: THREE.Object3D;
  readonly head: THREE.Object3D;
  readonly mouth: THREE.Object3D;
  readonly gaze: THREE.Object3D;
  readonly lashes: THREE.Object3D;
  readonly smile: THREE.Object3D;
  readonly leftArm: THREE.Object3D;
  readonly rightArm: THREE.Object3D;
  readonly leftElbow: THREE.Object3D;
  readonly rightElbow: THREE.Object3D;
  readonly leftFingers: THREE.Object3D;
  readonly rightFingers: THREE.Object3D;
  readonly leftThumb: THREE.Object3D;
  readonly rightThumb: THREE.Object3D;
  readonly leftWrist: THREE.Object3D;
  readonly rightWrist: THREE.Object3D;
  readonly leftHand: THREE.Object3D;
  readonly rightHand: THREE.Object3D;
  readonly leftLeg: THREE.Object3D;
  readonly rightLeg: THREE.Object3D;
  readonly leftKnee: THREE.Object3D;
  readonly rightKnee: THREE.Object3D;
  readonly leftAnkle: THREE.Object3D;
  readonly rightAnkle: THREE.Object3D;
  readonly girth: Girth;
  fit(look: Look): void;
}

export type Joint = Exclude<keyof Skeleton, "fit" | "girth">;

const SKIRT = ["skirtFront", "skirtBack", "leftSkirt", "rightSkirt"] as const;
type Panel = (typeof SKIRT)[number];
type Limb = Exclude<Bone, Panel>;

const POSED: readonly Joint[] = [...BONES.filter((bone): bone is Limb => bone !== "skirtFront" && bone !== "skirtBack"), "neck", "leftHand", "rightHand"];

const PARENTS: ReadonlyArray<readonly [Limb, Limb]> = [
  ["leftArm", "spine"],
  ["rightArm", "spine"],
  ["leftElbow", "leftArm"],
  ["rightElbow", "rightArm"],
  ["leftLeg", "body"],
  ["rightLeg", "body"],
  ["leftKnee", "leftLeg"],
  ["rightKnee", "rightLeg"],
  ["leftAnkle", "leftKnee"],
  ["rightAnkle", "rightKnee"],
  ["mouth", "head"],
  ["gaze", "head"],
  ["lashes", "head"],
  ["smile", "head"],
  ["leftWrist", "leftElbow"],
  ["rightWrist", "rightElbow"],
  ["leftFingers", "leftWrist"],
  ["rightFingers", "rightWrist"],
  ["leftThumb", "leftWrist"],
  ["rightThumb", "rightWrist"],
];

export function createSkeleton(lookCode: string): Skeleton {
  const joint = (name: string) => {
    const node = new THREE.Object3D();
    node.name = name;
    return node;
  };
  const limbs = Object.fromEntries(BONES.map((bone) => [bone, joint(bone)])) as Record<Limb, THREE.Object3D>;
  const root = joint("figure");
  const neck = joint("neck");
  const [leftHand, rightHand] = [joint("leftHand"), joint("rightHand")];
  root.add(limbs.body.add(limbs.spine.add(neck.add(limbs.head))));
  for (const [child, parent] of PARENTS) limbs[parent].add(limbs[child]);
  limbs.leftWrist.add(leftHand);
  limbs.rightWrist.add(rightHand);
  limbs.body.rotation.order = "YXZ";
  limbs.mouth.visible = false;

  const girth = { aside: 0, ahead: 0, behind: 0, hem: 0 };
  const fit = (look: Look) => {
    const body = shapeBody(look);
    Object.assign(girth, girthOf(body));
    root.scale.setScalar(STATURES[look.height]);
    limbs.head.position.fromArray(body.joint("head"));
    for (const [child, parent] of PARENTS) {
      const [from, to] = [body.joint(parent), body.joint(child)];
      limbs[child].position.set(to[0] - from[0], to[1] - from[1], to[2] - from[2]);
    }
    for (const [hand, wrist, side] of [[leftHand, "leftWrist", -1], [rightHand, "rightWrist", 1]] as const) {
      hand.position.copy(gripOf(body, wrist, side));
    }
  };
  fit(decodeLook(lookCode));
  return { ...limbs, root, neck, leftHand, rightHand, girth, fit };
}

const UPWARDS = new THREE.Vector3(0, 1, 0);
const [ahead, unturned] = [new THREE.Vector3(), new THREE.Quaternion()];

export function mimic(original: Skeleton, copy: Skeleton): void {
  for (const joint of POSED) {
    const { position, quaternion, scale } = original[joint];
    copy[joint].position.copy(position);
    copy[joint].quaternion.copy(quaternion);
    copy[joint].scale.copy(scale);
  }
  ahead.set(0, 0, 1).applyQuaternion(copy.body.quaternion);
  copy.body.quaternion.premultiply(unturned.setFromAxisAngle(UPWARDS, -Math.atan2(ahead.x, ahead.z)));
}

const FLOATS_A_JOINT = 7;

export function capture(skeleton: Skeleton): Float32Array {
  const pose = new Float32Array(POSED.length * FLOATS_A_JOINT);
  POSED.forEach((joint, i) => {
    skeleton[joint].quaternion.toArray(pose, i * FLOATS_A_JOINT);
    skeleton[joint].position.toArray(pose, i * FLOATS_A_JOINT + 4);
  });
  return pose;
}

export function strikePose(skeleton: Skeleton, pose: Float32Array): void {
  POSED.forEach((joint, i) => {
    skeleton[joint].quaternion.fromArray(pose, i * FLOATS_A_JOINT);
    skeleton[joint].position.fromArray(pose, i * FLOATS_A_JOINT + 4);
  });
}

function gripOf(body: Body, from: Bone, side: -1 | 1): THREE.Vector3 {
  const [wrist, joint] = [body.arm(side, WRIST_DROP, 0, 0), body.joint(from)];
  return new THREE.Vector3(wrist[0] - joint[0] - side * 0.008, wrist[1] - joint[1] - 0.071, wrist[2] - joint[2] - 0.008);
}

export function gaitBodyOf(root: THREE.Object3D, skeleton: Skeleton): GaitBody {
  return {
    root,
    bodyPivot: skeleton.body,
    spine: skeleton.spine,
    neck: skeleton.neck,
    head: skeleton.head,
    legs: [
      { hip: skeleton.leftLeg, knee: skeleton.leftKnee, ankle: skeleton.leftAnkle, footprint: FOOTPRINT },
      { hip: skeleton.rightLeg, knee: skeleton.rightKnee, ankle: skeleton.rightAnkle, footprint: FOOTPRINT },
    ],
  };
}

export function bearerBodyOf(gait: GaitBody, { leftArm, leftElbow, leftWrist, leftHand, leftFingers, leftThumb, rightArm, rightElbow, rightWrist, rightHand, rightFingers, rightThumb, girth }: Skeleton): BearerBody {
  return measureBearer(gait, [{ shoulder: leftArm, elbow: leftElbow, wrist: leftWrist, hand: leftHand, fingers: leftFingers, thumb: leftThumb }, { shoulder: rightArm, elbow: rightElbow, wrist: rightWrist, hand: rightHand, fingers: rightFingers, thumb: rightThumb }], girth);
}

const hidden = new THREE.Matrix4();
const down = new THREE.Vector3();
const pitched = new THREE.Matrix4();
const skirt = new THREE.Matrix4();
const FURTHEST_BACK = 0.95;
const DROOP = { front: 0.2, back: 0.34 };
const OVER_THE_KNEE = { aside: 0.0952, below: 0.12, ahead: 0.13 };
const GATHERED = { front: { width: 0.28, depth: 0.8 }, back: { width: 0.14, depth: 0.42 } };
const LAP = { height: 0.1, depth: 0.13, droop: 0.09 };

function pitchOf(leg: THREE.Object3D): number {
  down.set(0, -1, 0).applyQuaternion(leg.quaternion);
  return Math.atan2(down.z, -down.y);
}

function writeBone(target: Float32Array, start: number, { elements: m }: THREE.Matrix4, x: number, y: number, z: number): void {
  for (let row = 0; row < 3; row += 1) {
    const a = m[row]!;
    const b = m[row + 4]!;
    const c = m[row + 8]!;
    const at = start + row * 4;
    target[at] = a;
    target[at + 1] = b;
    target[at + 2] = c;
    target[at + 3] = m[row + 12]! - a * x - b * y - c * z;
  }
}

const isPanel = (bone: Bone): bone is Panel => (SKIRT as readonly Bone[]).includes(bone);

function hangPanel(panel: Panel, [x, y, z]: Vec, left: number, right: number, limbs: number): void {
  const seated = Math.sin(Math.max(0, Math.min(left, right)));
  const over = (leg: number) => {
    const pull = Math.max(leg, Math.min(0, Math.max(left, right)));
    return pull - mix(DROOP.front, LAP.droop, seated) * Math.sin(Math.max(0, pull));
  };
  const behind = Math.max(-FURTHEST_BACK, Math.min(left, right));
  const back = behind + DROOP.back * Math.sin(Math.max(0, behind));
  const pitches: Readonly<Record<Panel, readonly [onLeft: number, onRight: number]>> = {
    skirtFront: [over(left), over(right)],
    skirtBack: [back, back],
    leftSkirt: [over(left), over(left)],
    rightSkirt: [over(right), over(right)],
  };
  const [onLeft, onRight] = pitches[panel];
  const [sin, cos] = [(Math.sin(onLeft) + Math.sin(onRight)) / 2, (Math.cos(onLeft) + Math.cos(onRight)) / 2];
  const { aside, below, ahead } = OVER_THE_KNEE;
  const [forward, up] = [(Math.sin(onRight) - Math.sin(onLeft)) / (2 * aside), (Math.cos(onRight) - Math.cos(onLeft)) / (2 * aside)];
  const { width, depth } = panel === "skirtBack" ? GATHERED.back : GATHERED.front;
  const raised = panel === "skirtBack" ? 0 : seated * (LAP.height * limbs - LAP.depth * (1 - depth));
  const flat = 1 - depth * seated;
  pitched.set(
    1 - width * seated, 0, 0, x,
    forward * ahead - up * below, cos, sin * flat, y + raised * sin,
    forward * below + up * ahead, -sin, cos * flat, z + raised * cos,
    0, 0, 0, 1,
  );
}

export function writeBones(target: Float32Array, start: number, skeleton: Skeleton, rest: Body): void {
  const [left, right] = [pitchOf(skeleton.leftLeg), pitchOf(skeleton.rightLeg)];
  BONES.forEach((bone, index) => {
    const [x, y, z] = rest.joint(bone);
    const at = start + index * 12;
    if (isPanel(bone)) {
      hangPanel(bone, [x, y, z], left, right, rest.limbs);
      skirt.multiplyMatrices(skeleton.body.matrixWorld, pitched);
      writeBone(target, at, skirt, x, y, z);
      return;
    }
    const { matrixWorld, visible, parent } = skeleton[bone];
    const isSeen = visible && (parent !== skeleton.head || skeleton.head.visible);
    writeBone(target, at, isSeen ? matrixWorld : hidden.makeScale(0, 0, 0).copyPosition(matrixWorld), x, y, z);
  });
}
