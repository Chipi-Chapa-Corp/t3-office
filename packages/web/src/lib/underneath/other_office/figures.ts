import * as THREE from "three";
import type { Skeleton } from "../../people/skeleton.ts";
import { bendLegs, lowerOnto } from "../../sitting3d.ts";
import type { Vec } from "../../world/sculptor.ts";
import { UPRIGHT } from "../../world/seatPoses.ts";
import { STILL } from "../../world/sways.ts";

const SHOULDER = { up: 1.4, aside: 0.19 } as const;
const [UPPER_ARM, FOREARM] = [0.27, 0.32] as const;

interface Arm {
  readonly lift: number;
  readonly bend: number;
}

const CARRYING: Arm = { lift: 0.5, bend: 1.05 };
const OFFERING: Arm = { lift: 1.15, bend: 0.3 };
const WAIT_A_MOMENT: Arm = { lift: 2.05, bend: 0.75 };

export const HAND = { carrying: handOf(CARRYING), offering: handOf(OFFERING) } as const;

function handOf({ lift, bend }: Arm): readonly [up: number, ahead: number] {
  return [SHOULDER.up - UPPER_ARM * Math.cos(lift) - FOREARM * Math.cos(lift + bend), UPPER_ARM * Math.sin(lift) + FOREARM * Math.sin(lift + bend)];
}

export function inHand([across, up, out]: Vec, turn: number, [height, ahead]: readonly [number, number]): Vec {
  const [sin, cos] = [Math.sin(turn), Math.cos(turn)];
  return [across + ahead * sin - SHOULDER.aside * cos, up + height, out + ahead * cos + SHOULDER.aside * sin];
}

export function standAt([across, up, out]: Vec, turn: number, size = 1): THREE.Matrix4 {
  return new THREE.Matrix4().makeRotationY(turn).scale(new THREE.Vector3(size, size, size)).setPosition(across, up, out);
}

function moveRight({ rightArm, rightElbow }: Skeleton, { lift, bend }: Arm): void {
  rightArm.rotation.set(-lift, 0, 0);
  rightElbow.rotation.x = -bend;
}

export const carry = (skeleton: Skeleton): void => moveRight(skeleton, CARRYING);
export const holdOut = (skeleton: Skeleton): void => moveRight(skeleton, OFFERING);

export const type = (clock: number, eagerness: number) => (skeleton: Skeleton): void => {
  const beat = clock * 9;
  const tap = (phase: number) => Math.max(0, Math.sin(beat + phase)) * 0.09 * eagerness;
  skeleton.rightArm.rotation.set(-0.72 + tap(0), 0, 0.12);
  skeleton.leftArm.rotation.set(-0.72 + tap(Math.PI), 0, -0.12);
  skeleton.rightElbow.rotation.x = -0.86 - tap(0.7);
  skeleton.leftElbow.rotation.x = -0.86 - tap(Math.PI + 0.7);
  skeleton.head.rotation.x = 0.24 + Math.sin(clock * 0.7) * 0.03;
};

const STOOL = { floor: 0, height: 0.475, posture: UPRIGHT } as const;

export const sit = (busy: (skeleton: Skeleton) => void) => (skeleton: Skeleton): void => {
  lowerOnto(STOOL, skeleton, 0, STILL);
  const { leg, knee } = bendLegs(STOOL, STILL);
  for (const [hip, shin] of [[skeleton.leftLeg, skeleton.leftKnee], [skeleton.rightLeg, skeleton.rightKnee]] as const) {
    hip.rotation.x = leg;
    shin.rotation.x = knee;
  }
  busy(skeleton);
};

export const askToWait = (clock: number) => (skeleton: Skeleton): void => {
  type(clock, 0)(skeleton);
  moveRight(skeleton, WAIT_A_MOMENT);
};

export const turnCrank = (turned: number) => (skeleton: Skeleton): void => {
  const round = turned * Math.PI * 2;
  skeleton.rightArm.rotation.set(-0.85 + Math.sin(round) * 0.35, 0, 0);
  skeleton.rightElbow.rotation.x = -0.65 + Math.cos(round) * 0.35;
  skeleton.spine.rotation.x = 0.16 + Math.sin(round) * 0.07;
};

export const rest = ({ body, leftArm, rightArm, leftElbow, rightElbow, leftLeg, rightLeg, leftKnee, rightKnee }: Skeleton): void => {
  body.position.set(0, 0, 0);
  body.rotation.set(0, 0, 0);
  for (const joint of [leftArm, rightArm, leftElbow, rightElbow, leftLeg, rightLeg, leftKnee, rightKnee]) joint.rotation.set(0, 0, 0);
};

export const shuffle = (clock: number) => (skeleton: Skeleton): void => {
  rest(skeleton);
  const step = Math.sin(clock * 7);
  skeleton.leftLeg.rotation.x = -Math.max(0, step) * 0.32;
  skeleton.leftKnee.rotation.x = Math.max(0, step) * 0.5;
  skeleton.rightLeg.rotation.x = -Math.max(0, -step) * 0.32;
  skeleton.rightKnee.rotation.x = Math.max(0, -step) * 0.5;
};
