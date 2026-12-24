import * as THREE from "three";
import { CHAIR_ROLL_BACK, ROBOT_HIP_Y, type DeskSeating } from "@t3-office/protocol";
import { createDeskRhythm, type DeskKey, type HandSide } from "./deskRhythm.ts";

export type DeskActivity = "typing" | "waiting" | "failed" | "resting" | "listening" | "calling";

interface Spring {
  at: number;
  speed: number;
}

export type DeskSprings = Readonly<
  Record<
    | "hands"
    | "despair"
    | "scoot"
    | "yaw"
    | "lean"
    | "sway"
    | "twist"
    | "mouse"
    | "energy"
    | "bounce"
    | "recoil"
    | "windUp"
    | "cheer"
    | "raise"
    | "spin"
    | "headYaw"
    | "headPitch"
    | "headRoll",
    Spring
  >
>;

export interface DeskWorker {
  readonly yaw: number;
  readonly scoot: number;
  readonly bounce: number;
  readonly hasSlammed: boolean;
  readonly isShifting: boolean;
  readonly isRolledBack: boolean;
  readonly strokeCount: number;
  readonly lastKey: DeskKey;
  readonly springs: DeskSprings;
  step(dt: number, activity: DeskActivity, speakerYaw: number): void;
  resume(previous: DeskSprings): void;
  sitDown(): void;
}

export const DESK_MODEL = {
  keyPitchX: 0.042,
  keyRowsZ: [0.3654, 0.4089, 0.4524, 0.4959, 0.5394],
  keyTopY: 0.9175,
  keyRowDrop: 0.003,
  lastColumn: 7,
  mouseX: 0.442,
  mouseFingersZ: 0.412,
  mouseFingersY: 0.899,
} as const;

const THIGH_PITCH = -1.2;

const LAP = 0;
const READY = 0.5;
const KEYS = 1;

const HOME_SPREAD = 0.122;
const CLOSEST_TO_MIDDLE = 0.098;
const KEY_HOVER = 0.024;
const FINGER_PRESS = 0.4;
const HAND_PRESS = 0.02;
const MOUSE_ARC = 0.035;
const KEYS_ARC = 0.02;
const STROKE_LIFT = 0.095;
const CHIN_RAISE = 0.038;
const CHIN_WIDTH = 0.2;
const HEAD_LAG = 0.5;
const CHIN_TILT = 0.18;
const RECOIL_DELAY = 0.05;
const LIFTED_WRIST = -0.3;
const FULL_TURN = Math.PI * 2;
const IDLE_ENERGY = { waiting: 0.22, resting: 0.16, listening: 0.1, calling: 0.12 } as const;
const LONGEST_REACH = 0.985;
const RAISED_ARM_STRETCH = 0.7;
const RAISED_SHOULDER_LIFT = 0.05;

const FINGERTIP = new THREE.Vector3(0, -0.128, -0.024);
const X_AXIS = new THREE.Vector3(1, 0, 0);
const HAND_ORDER = "YXZ";

function handTurn(pitchDown: number, yaw: number, roll: number): THREE.Quaternion {
  return new THREE.Quaternion().setFromEuler(new THREE.Euler(pitchDown - Math.PI / 2, yaw, roll, HAND_ORDER));
}

function spring(at = 0): Spring {
  return { at, speed: 0 };
}

function settle(value: Spring, target: number, stiffness: number, dt: number): number {
  const offset = value.at - target;
  const drift = (value.speed + stiffness * offset) * dt;
  const decay = Math.exp(-stiffness * dt);
  value.speed = (value.speed - stiffness * drift) * decay;
  value.at = target + (offset + drift) * decay;
  return value.at;
}

function wobble(value: Spring, stiffness: number, dt: number): number {
  const damping = stiffness * 0.3;
  const pace = Math.sqrt(stiffness ** 2 - damping ** 2);
  const decay = Math.exp(-damping * dt);
  const cos = Math.cos(pace * dt);
  const sin = Math.sin(pace * dt);
  const { at, speed } = value;
  value.at = decay * (at * cos + ((speed + damping * at) / pace) * sin);
  value.speed = decay * (speed * cos - ((damping * speed + stiffness ** 2 * at) / pace) * sin);
  return value.at;
}

function ease(value: number): number {
  const t = Math.min(1, Math.max(0, value));
  return t * t * (3 - 2 * t);
}

interface Arm {
  readonly side: HandSide;
  readonly sign: 1 | -1;
  readonly shoulder: THREE.Object3D;
  readonly elbow: THREE.Object3D;
  readonly hand: THREE.Object3D;
  readonly index: THREE.Object3D;
  readonly fingers: THREE.Object3D;
  readonly upper: number;
  readonly lower: number;
  readonly keyX: Spring;
  readonly keyZ: Spring;
  readonly indexPress: Spring;
  readonly fingersPress: Spring;
  readonly lift: Spring;
  readonly lap: THREE.Vector3;
  readonly ready: THREE.Vector3;
  readonly temple: THREE.Vector3;
  readonly cheer: THREE.Vector3;
  readonly elbowOut: THREE.Vector3;
  readonly lapTurn: THREE.Quaternion;
  readonly keysTurn: THREE.Quaternion;
  readonly mouseTurn: THREE.Quaternion;
  readonly templeTurn: THREE.Quaternion;
  readonly cheerTurn: THREE.Quaternion;
  readonly raised: THREE.Vector3;
  readonly shoulderHeight: number;
}

interface Body {
  readonly pivot: THREE.Object3D;
  readonly head: THREE.Object3D;
  readonly thighs: readonly THREE.Object3D[];
  readonly knees: readonly THREE.Object3D[];
  readonly arms: readonly Arm[];
}

function findArm(root: THREE.Object3D, side: HandSide): Arm | null {
  const find = (joint: string) => root.getObjectByName(`${side}${joint}Pivot`);
  const shoulder = find("Arm");
  const elbow = find("Elbow");
  const hand = find("Hand");
  const index = find("Index");
  const fingers = find("Fingers");
  if (!shoulder || !elbow || !hand || !index || !fingers) return null;
  const sign = side === "Left" ? -1 : 1;
  return {
    side,
    sign,
    shoulder,
    elbow,
    hand,
    index,
    fingers,
    upper: -elbow.position.y,
    lower: -hand.position.y,
    keyX: spring(),
    keyZ: spring(),
    indexPress: spring(),
    fingersPress: spring(),
    lift: spring(),
    lap: new THREE.Vector3(sign * 0.165, 0.435, 0.195),
    ready: new THREE.Vector3(sign * 0.2, 0.655, 0.25),
    temple: new THREE.Vector3(sign * 0.355, 0.1, 0.035),
    cheer: new THREE.Vector3(sign * 0.4, 0.83, 0.07),
    elbowOut: new THREE.Vector3(sign * 0.95, -0.42, -0.22).normalize(),
    lapTurn: handTurn(0.42, sign * -0.1, 0),
    keysTurn: handTurn(0.42, sign * -0.12, 0),
    mouseTurn: handTurn(0.25, sign * 0.12, 0),
    templeTurn: new THREE.Quaternion().setFromEuler(
      new THREE.Euler(0.1, sign * (Math.PI / 2 - 0.15), Math.PI - sign * 0.12, HAND_ORDER),
    ),
    cheerTurn: new THREE.Quaternion().setFromEuler(new THREE.Euler(0.15, 0, Math.PI + sign * 0.35, HAND_ORDER)),
    raised: new THREE.Vector3(sign * 0.58, 1.2, 0.04),
    shoulderHeight: shoulder.position.y,
  };
}

function findBody(root: THREE.Object3D): Body | null {
  const find = (name: string) => root.getObjectByName(name);
  const pivot = find("BodyPivot");
  const head = find("HeadPivot");
  const thighs = [find("LeftLegPivot"), find("RightLegPivot")].filter((joint) => joint !== undefined);
  const knees = [find("LeftKneePivot"), find("RightKneePivot")].filter((joint) => joint !== undefined);
  const arms = [findArm(root, "Left"), findArm(root, "Right")].filter((arm) => arm !== null);
  if (!pivot || !head || thighs.length < 2 || knees.length < 2 || arms.length < 2) return null;
  return { pivot, head, thighs, knees, arms };
}

const deskPoint = new THREE.Vector3();
const mousePoint = new THREE.Vector3();
const wrist = new THREE.Vector3();
const wristTurn = new THREE.Quaternion();
const shoulderPoint = new THREE.Vector3();
const reach = new THREE.Vector3();
const bend = new THREE.Vector3();
const upperDirection = new THREE.Vector3();
const lowerDirection = new THREE.Vector3();
const hinge = new THREE.Vector3();
const boneY = new THREE.Vector3();
const boneZ = new THREE.Vector3();
const boneBasis = new THREE.Matrix4();
const upperTurn = new THREE.Quaternion();
const lowerTurn = new THREE.Quaternion();
const wristTilt = new THREE.Quaternion();
const inverseTurn = new THREE.Quaternion();
const headTurn = new THREE.Quaternion();
const hipPoint = new THREE.Vector3();

function aimBone(target: THREE.Quaternion, direction: THREE.Vector3): void {
  boneY.copy(direction).negate();
  boneZ.crossVectors(hinge, boneY);
  target.setFromRotationMatrix(boneBasis.makeBasis(hinge, boneY, boneZ));
}

function reachWith(arm: Arm, body: THREE.Object3D): void {
  shoulderPoint.copy(arm.shoulder.position).applyQuaternion(body.quaternion).add(body.position);
  reach.subVectors(wrist, shoulderPoint);
  const upper = arm.upper * arm.shoulder.scale.y;
  const lower = arm.lower * arm.shoulder.scale.y;
  const longest = (upper + lower) * LONGEST_REACH;
  const distance = Math.min(reach.length(), longest);
  reach.normalize();
  const along = (upper ** 2 - lower ** 2 + distance ** 2) / (2 * distance);
  const aside = Math.sqrt(upper ** 2 - along ** 2);
  bend.copy(arm.elbowOut).addScaledVector(reach, -arm.elbowOut.dot(reach)).normalize();
  upperDirection.copy(reach).multiplyScalar(along).addScaledVector(bend, aside);
  lowerDirection.copy(reach).multiplyScalar(distance).sub(upperDirection).normalize();
  upperDirection.normalize();
  hinge.crossVectors(lowerDirection, upperDirection).normalize();
  aimBone(upperTurn, upperDirection);
  aimBone(lowerTurn, lowerDirection);
  arm.shoulder.quaternion.copy(inverseTurn.copy(body.quaternion).invert()).multiply(upperTurn);
  arm.elbow.quaternion.copy(upperTurn.invert()).multiply(lowerTurn);
  arm.hand.quaternion.copy(lowerTurn.invert()).multiply(wristTurn);
}

export function createDeskWorker(root: THREE.Group, seating: DeskSeating, seed: number): DeskWorker | null {
  const body = findBody(root);
  if (!body) return null;
  const { fit, seatToDesk, chairBehindSeat, rootY } = seating;
  const { deskScaleX, deskScaleZ, robotScale, hasSideMonitors } = fit;
  const { pivot, head, thighs, knees, arms } = body;
  const seat = { x: root.position.x, z: root.position.z, yaw: root.rotation.y };
  const facing = Math.cos(seat.yaw);
  const columnWidth = DESK_MODEL.keyPitchX * deskScaleX;
  const homeColumn = Math.round(HOME_SPREAD / columnWidth);
  const innerColumn = Math.ceil(CLOSEST_TO_MIDDLE / columnWidth);
  const rhythm = createDeskRhythm(seed, { homeColumn, innerColumn, lastColumn: DESK_MODEL.lastColumn });

  const hands = spring(LAP);
  const despair = spring();
  const scoot = spring(CHAIR_ROLL_BACK);
  const yaw = spring();
  const lean = spring(-0.1);
  const sway = spring();
  const twist = spring();
  const mouse = spring();
  const headYaw = spring();
  const headPitch = spring();
  const headRoll = spring();
  const energy = spring();
  const bounce = spring();
  const recoil = spring();
  const windUp = spring();
  const cheer = spring();
  const raise = spring();
  const spin = spring();
  const tempo = 13.5 + seed * 4;
  let groove = seed * FULL_TURN;
  const headHeight = head.position.y;
  let hasWorked = false;
  let cheerLeft = 0;
  let recoilIn = Infinity;
  let turned = 0;
  let clock = seed * 97;
  let nodAt = 1;

  for (const arm of arms) {
    arm.keyX.at = arm.sign * homeColumn;
    arm.keyZ.at = 2;
  }

  const toSeatFrame = (point: THREE.Vector3, deskX: number, y: number, deskZ: number): THREE.Vector3 => {
    const cos = Math.cos(turned);
    const sin = Math.sin(turned);
    const x = -deskX * deskScaleX - sin * chairBehindSeat;
    const z = seatToDesk - deskZ * deskScaleZ + chairBehindSeat + scoot.at - cos * chairBehindSeat;
    return point.set(x * cos - z * sin, y - rootY - bounce.at, x * sin + z * cos).divideScalar(robotScale);
  };

  const moveChair = (activity: DeskActivity, speakerYaw: number, dt: number): void => {
    const isAtDesk = activity === "typing" || activity === "waiting" || activity === "failed";
    const isInFrontOfDesk = hands.at > READY - 0.08;
    const canRollIn = isInFrontOfDesk && Math.abs(yaw.at) < 0.06 && spin.at < 0.05 && raise.at < 0.12;
    const canRollOut = hands.at < READY + 0.1 && despair.at < 0.1;
    const isRolledIn = scoot.at < 0.06;
    const isRolledOut = scoot.at > CHAIR_ROLL_BACK * 0.72;

    const wantsHands = isAtDesk ? (activity === "failed" ? READY : KEYS) : LAP;
    let handsTarget: number = cheerLeft > 0 || cheer.at > 0.12 ? READY : wantsHands;
    if (wantsHands === KEYS && (!isRolledIn || despair.at > 0.12)) handsTarget = READY;
    if (wantsHands === LAP && (!isRolledOut || despair.at > 0.12)) handsTarget = READY;
    settle(hands, handsTarget, 9, dt);
    const isReady = Math.abs(hands.at - READY) < 0.06;
    settle(despair, activity === "failed" && isReady && cheer.at < 0.05 ? 1 : 0, 6.5, dt);

    if (activity === "typing") hasWorked = true;
    if (activity !== "resting") cheerLeft = 0;
    else if (hasWorked && isRolledOut && isReady) {
      hasWorked = false;
      cheerLeft = 1.7;
      spin.at += FULL_TURN;
    }
    cheerLeft -= dt;
    settle(cheer, cheerLeft > 0 && isRolledOut ? 1 : 0, 9, dt);
    settle(spin, 0, 3.4, dt);
    settle(raise, activity === "calling" && isRolledOut ? 1 : 0, 7, dt);

    let scootTarget = scoot.at;
    if (isAtDesk) scootTarget = canRollIn ? 0 : CHAIR_ROLL_BACK;
    else if (canRollOut) scootTarget = CHAIR_ROLL_BACK;
    settle(scoot, scootTarget, 6, dt);

    let yawTarget = 0;
    if ((activity === "listening" || activity === "calling") && isRolledOut) yawTarget = speakerYaw;
    if (activity === "resting" && isRolledOut) yawTarget = Math.sin(clock * 0.42) * 0.2;
    const turn = Math.atan2(Math.sin(yawTarget - yaw.at), Math.cos(yawTarget - yaw.at));
    settle(yaw, yaw.at + turn, activity === "resting" ? 2.4 : 5, dt);
    yaw.at = Math.atan2(Math.sin(yaw.at), Math.cos(yaw.at));
    turned = yaw.at + spin.at;
  };

  const feelRhythm = (activity: DeskActivity, dt: number): void => {
    const mood = activity === "typing" ? rhythm.energy : activity === "failed" ? despair.at * 0.85 : IDLE_ENERGY[activity];
    settle(energy, Math.max(mood, cheer.at), 9, dt);
    groove += dt * tempo * (0.35 + 0.65 * energy.at);
    if (rhythm.hasSlammed) recoilIn = RECOIL_DELAY;
    recoilIn -= dt;
    if (recoilIn <= 0) {
      recoilIn = Infinity;
      recoil.speed += 5;
      bounce.speed += 1.4;
    }
    wobble(recoil, 13, dt);
    bounce.speed += Math.cos(groove * 2) * energy.at * 23 * dt;
    wobble(bounce, 24, dt);
    settle(windUp, rhythm.isWindingUp ? 1 : 0, 15, dt);
  };

  const moveTrunk = (activity: DeskActivity, dt: number): void => {
    const isMousing = activity === "typing" && rhythm.isOnMouse;
    const side = hasSideMonitors ? 0.34 : 0.12;
    const beat = Math.sin(groove);
    const slowBeat = Math.sin(groove / 2);
    const power = energy.at;
    let leanTarget = Math.sin(clock * 1.5) * 0.008;
    let lookYaw = 0;
    let lookPitch = 0;
    let lookRoll = 0;
    let swayTarget = beat * 0.11 * power;
    let neckSpeed = 9;
    if (activity === "typing") {
      leanTarget += 0.08 + power * 0.07 - windUp.at * 0.2;
      lookYaw = rhythm.isLookingDown ? 0 : rhythm.gaze * side + slowBeat * 0.16 * power;
      lookPitch = (rhythm.isLookingDown ? 0.1 : -0.02) - Math.abs(beat) * 0.11 * power - windUp.at * 0.3;
      lookRoll = beat * 0.04 * power + rhythm.gaze * 0.05 * (1 - power);
      neckSpeed = 15;
    } else if (activity === "waiting") {
      leanTarget += 0.03;
      lookYaw = Math.sin(clock * 0.6) * 0.6 + Math.sin(clock * 1.3) * 0.15;
      lookPitch = -0.06 + Math.sin(clock * 0.9) * 0.07;
      lookRoll = Math.sin(clock * 0.75) * 0.13;
      neckSpeed = 5;
    } else if (activity === "failed") {
      leanTarget += 0.13 + Math.sin(groove / 3) * 0.07 * power;
      lookYaw = beat * 0.24 * ease(Math.sin(clock * 1.1) + 0.8) * despair.at;
      lookPitch = 0.14;
      lookRoll = slowBeat * 0.08 * despair.at;
      swayTarget = slowBeat * 0.09 * power;
      neckSpeed = 14;
    } else if (activity === "calling") {
      lookPitch = -0.1;
      lookYaw = Math.sin(clock * 0.5) * 0.12;
      lookRoll = 0.14 * raise.at + Math.sin(clock * 0.7) * 0.05;
      swayTarget = 0.16 * raise.at;
    } else if (activity === "resting") {
      leanTarget -= 0.17 * (1 - cheer.at);
      lookYaw = Math.sin(clock * 0.31 + 1) * 0.42 * (1 - cheer.at);
      lookPitch = -0.02 + Math.abs(beat) * 0.09 - cheer.at * 0.14;
      lookRoll = slowBeat * 0.09;
    } else {
      leanTarget += 0.09;
      if (clock > nodAt + 0.62) nodAt = clock + 0.7 + rhythm.random() * 1.6;
      lookPitch = clock > nodAt ? Math.sin((clock - nodAt) * 20) * 0.13 + 0.08 : -0.07;
      lookRoll = Math.sin(clock * 0.8) * 0.16;
      neckSpeed = 16;
    }
    settle(lean, leanTarget, 9, dt);
    settle(twist, isMousing ? 0.13 : slowBeat * 0.05 * power, 12, dt);
    settle(sway, isMousing ? 0.07 : swayTarget, 22, dt);
    settle(headYaw, lookYaw, neckSpeed * 0.7, dt);
    settle(headPitch, lookPitch, neckSpeed, dt);
    settle(headRoll, lookRoll, neckSpeed, dt);
  };

  const isTypingNow = (activity: DeskActivity): boolean => activity === "typing" && hands.at > 0.93;

  const liftHands = (activity: DeskActivity, dt: number): void => {
    for (const { side, lift } of arms) {
      const target = isTypingNow(activity) ? rhythm.hands[side].lift : 0;
      settle(lift, target, target > 1.5 ? 16 : 62, dt);
    }
  };

  const placeTrunk = (activity: DeskActivity): void => {
    const pitch = lean.at - recoil.at * 0.45;
    pivot.rotation.set(pitch, twist.at, sway.at, HAND_ORDER);
    hipPoint.set(0, ROBOT_HIP_Y, 0).applyQuaternion(pivot.quaternion);
    pivot.position.set(-hipPoint.x, ROBOT_HIP_Y - hipPoint.y, -hipPoint.z);
    const highestHand = Math.min(1, Math.max(arms[0]!.lift.at, arms[1]!.lift.at));
    const dip = Math.max(0, -bounce.at);
    head.position.y =
      headHeight + highestHand * CHIN_RAISE + Math.abs(headRoll.at) * CHIN_WIDTH + dip * HEAD_LAG;
    head.rotation.set(
      headPitch.at - lean.at * 0.6 + recoil.at * 0.5 - highestHand * CHIN_TILT,
      headYaw.at,
      headRoll.at,
      HAND_ORDER,
    );
    const kick = activity === "resting" ? 0.22 : 0.05 + energy.at * 0.32;
    const thigh = THIGH_PITCH - pitch + Math.max(0, bounce.at) * 3.2;
    for (let i = 0; i < 2; i += 1) {
      thighs[i]!.rotation.x = thigh;
      knees[i]!.rotation.x = -THIGH_PITCH - 0.16 - recoil.at * 0.9 + Math.sin(groove + i * Math.PI) * kick;
    }
  };

  const placeHand = (arm: Arm, activity: DeskActivity, dt: number): void => {
    const isTyping = isTypingNow(activity);
    const key = rhythm.hands[arm.side];
    settle(arm.keyX, isTyping ? key.column : arm.sign * homeColumn, 34, dt);
    settle(arm.keyZ, isTyping ? key.row : 2, 34, dt);
    const isTapping = isTyping || (activity === "waiting" && hands.at > 0.93);
    settle(arm.indexPress, isTapping && key.isIndexDown ? 1 : 0, 110, dt);
    settle(arm.fingersPress, isTapping && key.isFingersDown ? 1 : 0, 110, dt);
    const press = Math.max(arm.indexPress.at, arm.fingersPress.at);

    const row = Math.min(4, Math.max(0, arm.keyZ.at));
    const rowDepth = DESK_MODEL.keyRowsZ[0] + (DESK_MODEL.keyRowsZ[4] - DESK_MODEL.keyRowsZ[0]) * (row / 4);
    const keyTop = DESK_MODEL.keyTopY - row * DESK_MODEL.keyRowDrop;
    toSeatFrame(
      deskPoint,
      -arm.keyX.at * DESK_MODEL.keyPitchX,
      keyTop + KEY_HOVER * robotScale - press * HAND_PRESS,
      rowDepth,
    );
    wristTurn.copy(arm.keysTurn);
    wrist.copy(FINGERTIP).applyQuaternion(wristTurn);
    deskPoint.sub(wrist);
    deskPoint.y += arm.lift.at * STROKE_LIFT;
    wristTurn.multiply(wristTilt.setFromAxisAngle(X_AXIS, Math.min(1, arm.lift.at) * LIFTED_WRIST));

    if (arm.side === "Left" && mouse.at > 0.001) {
      const onMouse = ease(mouse.at);
      toSeatFrame(
        mousePoint,
        DESK_MODEL.mouseX,
        DESK_MODEL.mouseFingersY + KEY_HOVER * robotScale,
        DESK_MODEL.mouseFingersZ,
      );
      mousePoint.sub(wrist.copy(FINGERTIP).applyQuaternion(arm.mouseTurn));
      deskPoint.lerp(mousePoint, onMouse);
      deskPoint.y += Math.sin(onMouse * Math.PI) * MOUSE_ARC;
      wristTurn.slerp(arm.mouseTurn, onMouse);
    }

    const landing = ease((hands.at - READY) / (KEYS - READY));
    const raising = ease(hands.at / READY);
    wrist.lerpVectors(arm.lap, arm.ready, raising).lerp(deskPoint, landing);
    wrist.y += Math.sin(landing * Math.PI) * KEYS_ARC;
    if (raising < 1) wristTurn.slerp(arm.lapTurn, 1 - raising);

    if (despair.at > 0.001) {
      const grip = ease(despair.at);
      headTurn.copy(pivot.quaternion).multiply(head.quaternion);
      deskPoint.copy(arm.temple).applyQuaternion(headTurn);
      deskPoint.add(mousePoint.copy(head.position).applyQuaternion(pivot.quaternion)).add(pivot.position);
      wrist.lerp(deskPoint, grip);
      wrist.x += arm.sign * Math.sin(grip * Math.PI) * 0.14;
      wrist.y -= Math.sin(grip * Math.PI) * 0.05;
      headTurn.multiply(arm.templeTurn);
      wristTurn.slerp(headTurn, grip * grip);
    }

    if (cheer.at > 0.001) {
      const joy = ease(cheer.at);
      deskPoint.copy(arm.cheer).applyQuaternion(pivot.quaternion).add(pivot.position);
      deskPoint.y += Math.sin(groove * 2 + arm.sign) * 0.03;
      wrist.lerp(deskPoint, joy);
      wrist.x += arm.sign * Math.sin(joy * Math.PI) * 0.12;
      wristTurn.slerp(headTurn.copy(pivot.quaternion).multiply(arm.cheerTurn), joy);
    }

    if (arm.side === "Right") {
      const height = ease(raise.at);
      arm.shoulder.scale.setScalar(1 + height * RAISED_ARM_STRETCH);
      arm.shoulder.position.y = arm.shoulderHeight + height * RAISED_SHOULDER_LIFT;
      deskPoint.copy(arm.raised).applyQuaternion(pivot.quaternion).add(pivot.position);
      deskPoint.x += arm.sign * (1 + Math.sin(clock * 2.6)) * 0.03;
      wrist.lerp(deskPoint, height);
      wrist.x += arm.sign * Math.sin(height * Math.PI) * 0.26;
      wristTurn.slerp(headTurn.copy(pivot.quaternion).multiply(arm.cheerTurn), height);
    }

    arm.index.quaternion.setFromAxisAngle(X_AXIS, arm.indexPress.at * FINGER_PRESS - arm.fingersPress.at * 0.05);
    arm.fingers.quaternion.setFromAxisAngle(X_AXIS, arm.fingersPress.at * FINGER_PRESS - arm.indexPress.at * 0.05);
    reachWith(arm, pivot);
  };

  const pose = (activity: DeskActivity, speakerYaw: number, dt: number): void => {
    moveChair(activity, speakerYaw, dt);
    feelRhythm(activity, dt);
    moveTrunk(activity, dt);
    settle(mouse, activity === "typing" && rhythm.isOnMouse ? 1 : 0, 8, dt);
    const forward = chairBehindSeat * Math.cos(turned) - chairBehindSeat - scoot.at;
    const aside = chairBehindSeat * Math.sin(turned);
    root.position.set(seat.x + aside * facing, rootY + bounce.at, seat.z + forward * facing);
    root.rotation.y = seat.yaw + turned;
    liftHands(activity, dt);
    placeTrunk(activity);
    for (const arm of arms) placeHand(arm, activity, dt);
  };

  const springs: DeskSprings = {
    hands,
    despair,
    scoot,
    yaw,
    lean,
    sway,
    twist,
    mouse,
    energy,
    bounce,
    recoil,
    windUp,
    cheer,
    raise,
    spin,
    headYaw,
    headPitch,
    headRoll,
  };
  pose("resting", 0, 0);
  return {
    springs,
    get yaw() {
      return turned;
    },
    get bounce() {
      return bounce.at;
    },
    get hasSlammed() {
      return rhythm.hasSlammed;
    },
    get scoot() {
      return scoot.at;
    },
    get isShifting() {
      return (
        Math.abs(scoot.speed) > 0.01 ||
        Math.abs(hands.speed) > 0.02 ||
        Math.abs(despair.speed) > 0.02 ||
        Math.abs(yaw.speed + spin.speed) > 0.12
      );
    },
    get isRolledBack() {
      return scoot.at > CHAIR_ROLL_BACK * 0.9;
    },
    get strokeCount() {
      return rhythm.strokeCount;
    },
    get lastKey() {
      return rhythm.lastKey;
    },
    step(dt: number, activity: DeskActivity, speakerYaw: number): void {
      clock += dt;
      const canType = hands.at > 0.93 && despair.at < 0.05;
      const isTapping = canType && (activity === "typing" || activity === "waiting");
      rhythm.step(dt, isTapping ? activity : "idle", mouse.at);
      pose(activity, speakerYaw, dt);
    },
    resume(previous: DeskSprings): void {
      for (const name of Object.keys(springs) as (keyof DeskSprings)[]) Object.assign(springs[name], previous[name]);
      pose("resting", 0, 0);
    },
    sitDown(): void {
      for (const joint of Object.values(springs)) Object.assign(joint, spring());
      hands.at = LAP;
      scoot.at = CHAIR_ROLL_BACK;
      pose("resting", 0, 0);
    },
  };
}
