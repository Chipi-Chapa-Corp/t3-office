import * as THREE from "three";
import { JANITOR_FALL_MS, JANITOR_RECOVER_MS, type JanitorState } from "@t3-office/protocol";
import { cloneModel } from "./modelLoader.ts";
import { WORLD_SCALE, toWorldX, toWorldZ } from "./office3dBuilder.ts";

export interface JanitorBodyRig {
  readonly root: THREE.Object3D;
  readonly bodyPivot: THREE.Object3D;
  readonly headPivot: THREE.Object3D;
  readonly leftArm: THREE.Object3D | null;
  readonly rightArm: THREE.Object3D | null;
  readonly leftElbow: THREE.Object3D | null;
  readonly rightElbow: THREE.Object3D | null;
  readonly leftLeg: THREE.Object3D | null;
  readonly rightLeg: THREE.Object3D | null;
  readonly leftKnee: THREE.Object3D | null;
  readonly rightKnee: THREE.Object3D | null;
  readonly stunStarsGroup: THREE.Object3D;
}

export interface JanitorCarrier {
  readonly mount: THREE.Object3D;
  readonly yaw: number;
  readonly speed: number;
}

export interface BodyPose {
  readonly hip: THREE.Vector3;
  headAngle: number;
  tilt: number;
  roll: number;
}

type Joint = readonly [x: number, y: number, z: number];

interface LimbPose {
  readonly head: Joint;
  readonly leftArm: Joint;
  readonly rightArm: Joint;
  readonly leftElbow: Joint;
  readonly rightElbow: Joint;
  readonly leftLeg: Joint;
  readonly rightLeg: Joint;
  readonly leftKnee: Joint;
  readonly rightKnee: Joint;
}

const JOINTS = [
  "leftArm",
  "rightArm",
  "leftElbow",
  "rightElbow",
  "leftLeg",
  "rightLeg",
  "leftKnee",
  "rightKnee",
] as const;

const STARTLED: LimbPose = {
  head: [-0.12, 0, 0],
  leftArm: [-1.7, 0, -0.35],
  rightArm: [-1.7, 0, 0.35],
  leftElbow: [-1.2, 0, 0],
  rightElbow: [-1.2, 0, 0],
  leftLeg: [0.1, 0, -0.06],
  rightLeg: [-0.1, 0, 0.06],
  leftKnee: [0.12, 0, 0],
  rightKnee: [0.12, 0, 0],
};

const FLAILING: LimbPose = {
  head: [-0.45, 0, 0.3],
  leftArm: [-2.3, 0, -0.7],
  rightArm: [-1.5, 0, 0.9],
  leftElbow: [-0.3, 0, 0],
  rightElbow: [-0.7, 0, 0],
  leftLeg: [-0.55, 0, -0.12],
  rightLeg: [-0.15, 0, 0.14],
  leftKnee: [0.7, 0, 0],
  rightKnee: [0.3, 0, 0],
};

const SPRAWLED_FACE_UP: LimbPose = {
  head: [0.05, 0.55, 0.12],
  leftArm: [0.06, 0, -1.25],
  rightArm: [0.06, 0, 2.2],
  leftElbow: [-0.1, 0, -0.5],
  rightElbow: [-0.1, 0, 0.6],
  leftLeg: [-0.75, 0, -0.16],
  rightLeg: [0.02, 0, 0.22],
  leftKnee: [1.35, 0, 0],
  rightKnee: [0.06, 0, 0],
};

const SPRAWLED_FACE_DOWN: LimbPose = {
  head: [-0.1, 1.25, 0],
  leftArm: [-0.05, 0, -2.3],
  rightArm: [-0.05, 0, 1.1],
  leftElbow: [-0.1, 0, -0.5],
  rightElbow: [-0.1, 0, 0.4],
  leftLeg: [0.02, 0, -0.24],
  rightLeg: [0.02, 0, 0.12],
  leftKnee: [0.08, 0, 0],
  rightKnee: [0.5, 0, 0],
};

const DRAPED: LimbPose = {
  head: [0.62, 0, 0],
  leftArm: [-1.45, 0, -0.1],
  rightArm: [-1.45, 0, 0.1],
  leftElbow: [-0.15, 0, 0],
  rightElbow: [-0.15, 0, 0],
  leftLeg: [-0.85, 0, -0.06],
  rightLeg: [-0.85, 0, 0.06],
  leftKnee: [0.3, 0, 0],
  rightKnee: [0.3, 0, 0],
};

const SITTING: LimbPose = {
  head: [0.35, 0, 0],
  leftArm: [0.55, 0, -0.35],
  rightArm: [-1.95, 0, -0.25],
  leftElbow: [-0.1, 0, 0],
  rightElbow: [-1.75, 0, 0],
  leftLeg: [-1.5, 0, -0.18],
  rightLeg: [-1.5, 0, 0.18],
  leftKnee: [0.5, 0, 0],
  rightKnee: [0.25, 0, 0],
};

const WOOZY: LimbPose = {
  head: [0.22, 0, 0],
  leftArm: [-0.35, 0, -0.5],
  rightArm: [-1.95, 0, -0.25],
  leftElbow: [-0.3, 0, 0],
  rightElbow: [-1.75, 0, 0],
  leftLeg: [0, 0, -0.08],
  rightLeg: [0, 0, 0.08],
  leftKnee: [0.1, 0, 0],
  rightKnee: [0.1, 0, 0],
};

const STANDING: LimbPose = {
  head: [0, 0, 0],
  leftArm: [0, 0, 0],
  rightArm: [0, 0, 0],
  leftElbow: [-0.2, 0, 0],
  rightElbow: [-0.2, 0, 0],
  leftLeg: [0, 0, 0],
  rightLeg: [0, 0, 0],
  leftKnee: [0, 0, 0],
  rightKnee: [0, 0, 0],
};

export const HIP_LOCAL_Y = 0.82;
const HIP_STANDING = 0.92;
export const HIP_ON_FLOOR = 0.17;
const HIP_ABOVE_MOUNT = 0.2;
const DROP_SEC = 0.35;
const FALL_SEC = JANITOR_FALL_MS / 1000;
const TOPPLE_SHARE = 0.78;
const MOP_ON_FLOOR = 0.085;
const MOP_TOPPLE_SPEED = 0.6;

const AXIS_X = new THREE.Vector3(1, 0, 0);
const AXIS_Y = new THREE.Vector3(0, 1, 0);
const scratchQuat = new THREE.Quaternion();
const scratchScale = new THREE.Vector3();
const scratchHip = new THREE.Vector3();

function smooth(from: number, to: number, value: number): number {
  return THREE.MathUtils.smoothstep(value, from, to);
}

function mix(a: number, b: number, share: number): number {
  return a + (b - a) * share;
}

function wrapAngle(angle: number): number {
  return Math.atan2(Math.sin(angle), Math.cos(angle));
}

export function toppleShare(ageSec: number): number {
  const p = ageSec / FALL_SEC;
  if (p <= 0) return 0;
  if (p < TOPPLE_SHARE) return (p / TOPPLE_SHARE) ** 2.4;
  if (p >= 1) return 1;
  return 1 - Math.sin(((p - TOPPLE_SHARE) / (1 - TOPPLE_SHARE)) * Math.PI) * 0.07;
}

function standingRoll(state: JanitorState, headAngle: number): number {
  return wrapAngle(state.angle - headAngle - Math.PI);
}

function restingRoll(state: JanitorState, headAngle: number): number {
  const roll = standingRoll(state, headAngle);
  return Math.abs(roll) <= Math.PI / 2 ? 0 : Math.sign(roll) * Math.PI;
}

export function lyingPose(state: JanitorState, headAngle: number): BodyPose {
  return {
    hip: new THREE.Vector3(
      toWorldX(state.x) + Math.sin(headAngle) * HIP_STANDING,
      HIP_ON_FLOOR,
      toWorldZ(state.y) + Math.cos(headAngle) * HIP_STANDING,
    ),
    headAngle,
    tilt: Math.PI / 2,
    roll: restingRoll(state, headAngle),
  };
}

export function fallingPose(state: JanitorState, headAngle: number, ageSec: number): BodyPose {
  const share = toppleShare(ageSec);
  const tilt = (share * Math.PI) / 2;
  return {
    hip: new THREE.Vector3(
      toWorldX(state.x) + Math.sin(headAngle) * Math.sin(tilt) * HIP_STANDING,
      Math.cos(tilt) * HIP_STANDING + Math.sin(tilt) * HIP_ON_FLOOR,
      toWorldZ(state.y) + Math.cos(headAngle) * Math.sin(tilt) * HIP_STANDING,
    ),
    headAngle,
    tilt,
    roll: mix(standingRoll(state, headAngle), restingRoll(state, headAngle), smooth(0, 0.8, share)),
  };
}

export function recoveringPose(state: JanitorState, headAngle: number, ageSec: number): BodyPose {
  const p = ageSec / (JANITOR_RECOVER_MS / 1000);
  const rolledOver = smooth(0.02, 0.18, p);
  const satUp = smooth(0.18, 0.42, p);
  const stoodUp = smooth(0.5, 0.74, p);
  const reach = HIP_STANDING * (1 - stoodUp);
  const sway = Math.sin(p * 22) * 0.09 * satUp * (1 - smooth(0.85, 1, p));
  return {
    hip: new THREE.Vector3(
      toWorldX(state.x) + Math.sin(headAngle) * reach,
      mix(HIP_ON_FLOOR, HIP_STANDING, stoodUp),
      toWorldZ(state.y) + Math.cos(headAngle) * reach,
    ),
    headAngle,
    tilt: mix(Math.PI / 2, 0, satUp) + sway,
    roll: mix(restingRoll(state, headAngle), 0, rolledOver),
  };
}

function recoveringLimbs(state: JanitorState, headAngle: number, ageSec: number): LimbPose {
  const p = ageSec / (JANITOR_RECOVER_MS / 1000);
  if (p < 0.18) return sprawledLimbs(state, headAngle);
  if (p < 0.52) return SITTING;
  return p < 0.9 ? WOOZY : STANDING;
}

function sprawledLimbs(state: JanitorState, headAngle: number): LimbPose {
  return restingRoll(state, headAngle) === 0 ? SPRAWLED_FACE_UP : SPRAWLED_FACE_DOWN;
}

function applyBodyPose(rig: JanitorBodyRig, pose: BodyPose): void {
  rig.root.position.set(pose.hip.x, 0, pose.hip.z);
  rig.bodyPivot.quaternion
    .setFromAxisAngle(AXIS_Y, pose.headAngle + Math.PI)
    .multiply(scratchQuat.setFromAxisAngle(AXIS_X, -pose.tilt))
    .multiply(scratchQuat.setFromAxisAngle(AXIS_Y, pose.roll));
  rig.bodyPivot.parent!.getWorldScale(scratchScale);
  scratchHip.set(0, HIP_LOCAL_Y, 0).applyQuaternion(rig.bodyPivot.quaternion);
  rig.bodyPivot.position.set(-scratchHip.x, pose.hip.y / scratchScale.y - scratchHip.y, -scratchHip.z);
}

function easeLimbs(rig: JanitorBodyRig, limbs: LimbPose, share: number, swing: number): void {
  const ease = (joint: THREE.Object3D | null, target: Joint, offsetX: number): void => {
    if (!joint) return;
    joint.rotation.x += (target[0] + offsetX - joint.rotation.x) * share;
    joint.rotation.y += (target[1] - joint.rotation.y) * share;
    joint.rotation.z += (target[2] - joint.rotation.z) * share;
  };
  ease(rig.headPivot, limbs.head, swing * 0.4);
  for (const name of JOINTS) {
    ease(rig[name], limbs[name], name.startsWith("left") ? swing : -swing);
  }
}

interface Flight {
  readonly from: BodyPose;
  readonly durationSec: number;
  readonly somersaults: number;
  readonly apex: number;
  ageSec: number;
}

export interface JanitorBodyFrame {
  readonly state: JanitorState;
  readonly serverNow: number;
  readonly dt: number;
  readonly time: number;
  readonly carrier: JanitorCarrier | null;
}

export interface JanitorBodyAnimator {
  toss(durationSec: number): void;
  step(frame: JanitorBodyFrame): { readonly hitFloor: boolean; readonly labelY: number };
  reset(asleep: boolean): void;
}

export function createJanitorBodyAnimator(rig: JanitorBodyRig): JanitorBodyAnimator {
  let pose: BodyPose | null = null;
  let flight: Flight | null = null;
  let wasCarried = false;
  let lastFallSec = Number.POSITIVE_INFINITY;

  const launch = (from: BodyPose, durationSec: number, somersaults: number, apex: number): void => {
    flight = { from, durationSec, somersaults, apex, ageSec: 0 };
  };

  return {
    toss(durationSec) {
      if (pose) launch(pose, durationSec, 1, 0.9);
    },

    reset(asleep) {
      pose = asleep
        ? {
            hip: rig.bodyPivot.localToWorld(new THREE.Vector3(0, HIP_LOCAL_Y, 0)),
            headAngle: -Math.PI / 2,
            tilt: Math.PI / 2,
            roll: 0,
          }
        : null;
      rig.stunStarsGroup.visible = false;
      flight = null;
      wasCarried = false;
      lastFallSec = Number.NEGATIVE_INFINITY;
    },

    step({ state, serverNow, dt, time, carrier }) {
      const knockout = state.knockout!;
      const { angle } = knockout;
      const fallSec = (serverNow - knockout.impactAt) / 1000;
      const recoverSec = (serverNow - knockout.wakeAt) / 1000;
      const limbShare = Math.min(1, dt * 11);
      let hitFloor = false;

      if (carrier) {
        flight = null;
        const mount = carrier.mount.getWorldPosition(new THREE.Vector3());
        const stride = Math.min(1, carrier.speed / 3);
        mount.y += HIP_ABOVE_MOUNT + Math.abs(Math.sin(time * 14)) * 0.05 * stride;
        pose = {
          hip: mount,
          headAngle: carrier.yaw + Math.PI / 2,
          tilt: Math.PI / 2 + Math.sin(time * 7) * 0.05 * stride,
          roll: Math.PI,
        };
        easeLimbs(rig, DRAPED, limbShare, Math.sin(time * 7) * (0.05 + stride * 0.3));
      } else {
        if (wasCarried && pose && !flight) launch(pose, DROP_SEC, 0, 0);
        if (pose && fallSec >= 0 && lastFallSec < 0) launch(pose, FALL_SEC * TOPPLE_SHARE, 0, 0.35);

        if (flight) {
          flight.ageSec += dt;
          const p = Math.min(1, flight.ageSec / flight.durationSec);
          const target =
            state.phase === "recovering"
              ? recoveringPose(state, angle, recoverSec)
              : lyingPose(state, angle);
          const { from } = flight;
          const hip = from.hip.clone().lerp(target.hip, p);
          hip.y = mix(from.hip.y, target.hip.y, p * p) + Math.sin(p * Math.PI) * flight.apex;
          pose = {
            hip,
            headAngle: from.headAngle + wrapAngle(angle - from.headAngle) * p,
            tilt: mix(from.tilt, target.tilt, p) - p * flight.somersaults * Math.PI * 2,
            roll: mix(from.roll, target.roll, p),
          };
          easeLimbs(rig, FLAILING, limbShare, Math.sin(time * 21) * 0.4);
          if (p >= 1) {
            flight = null;
            pose = target;
            hitFloor = true;
          }
        } else if (state.phase === "recovering") {
          pose = recoveringPose(state, angle, recoverSec);
          easeLimbs(rig, recoveringLimbs(state, angle, recoverSec), limbShare, Math.sin(time * 5) * 0.08);
        } else if (fallSec < 0) {
          if (!pose) {
            applyBodyPose(rig, fallingPose(state, angle, fallSec));
            easeLimbs(rig, STARTLED, limbShare, Math.sin(time * 40) * 0.06);
          }
        } else {
          pose = fallingPose(state, angle, fallSec);
          const toppled = fallSec >= FALL_SEC * TOPPLE_SHARE;
          hitFloor = toppled && lastFallSec < FALL_SEC * TOPPLE_SHARE;
          easeLimbs(
            rig,
            toppled ? sprawledLimbs(state, angle) : FLAILING,
            limbShare,
            toppled ? Math.sin(time * 1.7) * 0.025 : 0,
          );
        }
      }

      wasCarried = carrier !== null;
      lastFallSec = fallSec;
      if (pose) applyBodyPose(rig, pose);
      rig.stunStarsGroup.visible = fallSec >= 0;
      if (fallSec >= 0) {
        rig.root.updateMatrixWorld(true);
        rig.headPivot.getWorldPosition(rig.stunStarsGroup.position);
        rig.root.worldToLocal(rig.stunStarsGroup.position);
        rig.stunStarsGroup.position.y += 0.42;
        rig.stunStarsGroup.rotation.y = time * 4.2;
      }
      return { hitFloor, labelY: Math.max(1, pose ? pose.hip.y + 0.9 : HIP_STANDING + 1.1) };
    },
  };
}

const PICKUP_REACH = 105;

export function isBodyWithinReach(
  state: JanitorState,
  serverNow: number,
  point: { readonly x: number; readonly y: number },
): boolean {
  if (state.phase !== "unconscious" || !state.knockout) return false;
  const { angle, settledAt } = state.knockout;
  const hipOffset = HIP_STANDING / WORLD_SCALE;
  const hipX = state.x + Math.sin(angle) * hipOffset;
  const hipY = state.y + Math.cos(angle) * hipOffset;
  return serverNow >= settledAt && Math.hypot(hipX - point.x, hipY - point.y) <= PICKUP_REACH;
}

const STANDING_HEIGHT = 1.9;
const AIM_RADIUS = 0.42;

export function aimAtJanitor(ray: THREE.Ray, state: JanitorState): THREE.Vector3 | null {
  if (state.phase === "unconscious") return null;
  const feet = new THREE.Vector3(toWorldX(state.x), 0, toWorldZ(state.y));
  const head = feet.clone().setY(STANDING_HEIGHT);
  return ray.distanceSqToSegment(feet, head) <= AIM_RADIUS ** 2 ? feet : null;
}

export function createDroppedMop(): THREE.Group {
  const root = new THREE.Group();
  root.name = "DroppedMop";
  const mop = cloneModel("janitor/mop_held");
  if (mop) root.add(mop);
  root.visible = false;
  return root;
}

export function stepDroppedMop(mop: THREE.Object3D, state: JanitorState, serverNow: number): void {
  mop.visible = state.droppedMop !== null;
  if (!state.droppedMop) return;
  const { x, y, angle } = state.droppedMop;
  const share = state.knockout
    ? toppleShare(((serverNow - state.knockout.impactAt) / 1000) * MOP_TOPPLE_SPEED)
    : 1;
  mop.position.set(
    toWorldX(x + Math.sin(angle) * (0.3 / WORLD_SCALE)),
    MOP_ON_FLOOR * share,
    toWorldZ(y + Math.cos(angle) * (0.3 / WORLD_SCALE)),
  );
  mop.quaternion
    .setFromAxisAngle(AXIS_Y, angle)
    .multiply(scratchQuat.setFromAxisAngle(AXIS_X, (share * Math.PI) / 2));
  mop.updateMatrixWorld(true);
}
