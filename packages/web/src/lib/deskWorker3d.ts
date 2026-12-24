import * as THREE from "three";
import { createDeskRhythm, type DeskKey, type HandSide } from "./deskRhythm.ts";

export type DeskActivity = "typing" | "waiting" | "failed" | "resting" | "listening";

export interface DeskFit {
  readonly deskScaleX: number;
  readonly deskScaleZ: number;
  readonly robotScale: number;
  readonly chairScale: number;
  readonly hasSideMonitors: boolean;
}

export interface DeskSeating {
  readonly fit: DeskFit;
  readonly seatToDesk: number;
  readonly chairBehindSeat: number;
  readonly rootY: number;
  readonly seatLift: number;
}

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
    | "headYaw"
    | "headPitch"
    | "headRoll",
    Spring
  >
>;

export interface DeskWorker {
  readonly yaw: number;
  readonly scoot: number;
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
  frontEdge: 0.662,
  keyPitchX: 0.042,
  keyRowsZ: [0.3654, 0.4089, 0.4524, 0.4959, 0.5394],
  keyTopY: 0.9175,
  keyRowDrop: 0.003,
  lastColumn: 7,
  mouseX: 0.442,
  mouseFingersZ: 0.412,
  mouseFingersY: 0.899,
} as const;

const ROBOT = { shoulderY: 0.615, hipY: 0.355, chestDepth: 0.135, thighRadius: 0.072 } as const;
const CHAIR = { cushionTop: 0.48, armrestFront: 0.183 } as const;

const SHOULDER_HEIGHT = 0.99;
const CHEST_CLEARANCE = 0.085;
const ARMREST_CLEARANCE = 0.09;
export const ROLL_BACK = 0.36;
const THIGH_PITCH = -1.2;

const LAP = 0;
const READY = 0.5;
const KEYS = 1;

const HOME_SPREAD = 0.122;
const CLOSEST_TO_MIDDLE = 0.088;
const KEY_HOVER = 0.024;
const FINGER_PRESS = 0.4;
const HAND_PRESS = 0.02;
const MOUSE_ARC = 0.035;
const KEYS_ARC = 0.02;
const LONGEST_REACH = 0.985;

const FINGERTIP = new THREE.Vector3(0, -0.128, -0.024);
const X_AXIS = new THREE.Vector3(1, 0, 0);
const HAND_ORDER = "YXZ";

function handTurn(pitchDown: number, yaw: number, roll: number): THREE.Quaternion {
  return new THREE.Quaternion().setFromEuler(new THREE.Euler(pitchDown - Math.PI / 2, yaw, roll, HAND_ORDER));
}

export function planDeskSeating(fit: DeskFit): DeskSeating {
  const { deskScaleZ, robotScale, chairScale } = fit;
  const rootY = SHOULDER_HEIGHT - ROBOT.shoulderY * robotScale;
  const cushionY = rootY + (ROBOT.hipY - ROBOT.thighRadius) * robotScale;
  return {
    fit,
    seatToDesk: DESK_MODEL.frontEdge * deskScaleZ + ROBOT.chestDepth * robotScale + CHEST_CLEARANCE,
    chairBehindSeat: CHAIR.armrestFront * chairScale + ARMREST_CLEARANCE * robotScale,
    rootY,
    seatLift: cushionY / chairScale - CHAIR.cushionTop,
  };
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
  readonly lap: THREE.Vector3;
  readonly ready: THREE.Vector3;
  readonly temple: THREE.Vector3;
  readonly elbowOut: THREE.Vector3;
  readonly lapTurn: THREE.Quaternion;
  readonly keysTurn: THREE.Quaternion;
  readonly mouseTurn: THREE.Quaternion;
  readonly templeTurn: THREE.Quaternion;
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
    lap: new THREE.Vector3(sign * 0.165, 0.435, 0.195),
    ready: new THREE.Vector3(sign * 0.2, 0.655, 0.25),
    temple: new THREE.Vector3(sign * 0.355, 0.1, 0.035),
    elbowOut: new THREE.Vector3(sign * 0.86, -0.45, -0.24).normalize(),
    lapTurn: handTurn(0.42, sign * -0.1, 0),
    keysTurn: handTurn(0.42, sign * -0.12, 0),
    mouseTurn: handTurn(0.25, sign * 0.12, 0),
    templeTurn: new THREE.Quaternion().setFromEuler(
      new THREE.Euler(0.1, sign * (Math.PI / 2 - 0.15), Math.PI - sign * 0.12, HAND_ORDER),
    ),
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
  const longest = (arm.upper + arm.lower) * LONGEST_REACH;
  const distance = Math.min(reach.length(), longest);
  reach.normalize();
  const along = (arm.upper ** 2 - arm.lower ** 2 + distance ** 2) / (2 * distance);
  const aside = Math.sqrt(arm.upper ** 2 - along ** 2);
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
  const scoot = spring(ROLL_BACK);
  const yaw = spring();
  const lean = spring(-0.1);
  const sway = spring();
  const twist = spring();
  const mouse = spring();
  const headYaw = spring();
  const headPitch = spring();
  const headRoll = spring();
  let clock = seed * 97;
  let nodAt = 1;

  for (const arm of arms) {
    arm.keyX.at = arm.sign * homeColumn;
    arm.keyZ.at = 2;
  }

  const toSeatFrame = (point: THREE.Vector3, deskX: number, y: number, deskZ: number): THREE.Vector3 => {
    const x = -deskX * deskScaleX - Math.sin(yaw.at) * chairBehindSeat;
    const z = seatToDesk - deskZ * deskScaleZ + chairBehindSeat + scoot.at - Math.cos(yaw.at) * chairBehindSeat;
    const cos = Math.cos(yaw.at);
    const sin = Math.sin(yaw.at);
    return point.set(x * cos - z * sin, y - rootY, x * sin + z * cos).divideScalar(robotScale);
  };

  const moveChair = (activity: DeskActivity, speakerYaw: number, dt: number): void => {
    const isAtDesk = activity === "typing" || activity === "waiting" || activity === "failed";
    const isInFrontOfDesk = hands.at > READY - 0.08;
    const canRollIn = isInFrontOfDesk && Math.abs(yaw.at) < 0.06;
    const canRollOut = hands.at < READY + 0.1 && despair.at < 0.1;
    const isRolledIn = scoot.at < 0.06;
    const isRolledOut = scoot.at > ROLL_BACK * 0.72;

    const wantsHands = isAtDesk ? (activity === "failed" ? READY : KEYS) : LAP;
    let handsTarget = wantsHands;
    if (wantsHands === KEYS && (!isRolledIn || despair.at > 0.12)) handsTarget = READY;
    if (wantsHands === LAP && (!isRolledOut || despair.at > 0.12)) handsTarget = READY;
    settle(hands, handsTarget, 9, dt);
    const isReady = Math.abs(hands.at - READY) < 0.06;
    settle(despair, activity === "failed" && isReady ? 1 : 0, 6.5, dt);

    let scootTarget = scoot.at;
    if (isAtDesk) scootTarget = canRollIn ? 0 : ROLL_BACK;
    else if (canRollOut) scootTarget = ROLL_BACK;
    settle(scoot, scootTarget, 6, dt);

    let yawTarget = 0;
    if (activity === "listening" && isRolledOut) yawTarget = speakerYaw;
    if (activity === "resting" && isRolledOut) yawTarget = Math.sin(clock * 0.42) * 0.2;
    const turn = Math.atan2(Math.sin(yawTarget - yaw.at), Math.cos(yawTarget - yaw.at));
    settle(yaw, yaw.at + turn, activity === "resting" ? 2.4 : 5, dt);
    yaw.at = Math.atan2(Math.sin(yaw.at), Math.cos(yaw.at));
  };

  const moveTrunk = (activity: DeskActivity, dt: number): void => {
    const breath = Math.sin(clock * 1.5) * 0.008;
    const isMousing = activity === "typing" && rhythm.isOnMouse;
    const side = hasSideMonitors ? 0.4 : 0.12;
    let leanTarget = 0;
    let lookYaw = 0;
    let lookPitch = 0;
    let lookRoll = 0;
    let neckSpeed = 5;
    if (activity === "typing") {
      leanTarget = 0.1 + rhythm.focus * 0.05;
      lookYaw = rhythm.isLookingDown ? 0 : rhythm.gaze * side;
      lookPitch = rhythm.isLookingDown ? 0.2 : 0.03;
      lookRoll = rhythm.gaze * 0.03;
      neckSpeed = 7;
    } else if (activity === "waiting") {
      leanTarget = 0.03;
      lookYaw = Math.sin(clock * 0.37) * 0.55 + Math.sin(clock * 0.83) * 0.12;
      lookPitch = -0.05 + Math.sin(clock * 0.61) * 0.06;
      lookRoll = Math.sin(clock * 0.29) * 0.06;
      neckSpeed = 3;
    } else if (activity === "failed") {
      leanTarget = 0.17;
      lookYaw = Math.sin(clock * 2.6) * 0.17 * ease(Math.sin(clock * 0.7) + 0.7);
      lookPitch = 0.2;
    } else if (activity === "resting") {
      leanTarget = -0.17;
      lookYaw = Math.sin(clock * 0.31 + 1) * 0.42;
      lookPitch = -0.02 + Math.sin(clock * 0.47) * 0.07;
      lookRoll = Math.sin(clock * 0.23) * 0.07;
      neckSpeed = 2.5;
    } else {
      leanTarget = 0.07;
      if (clock > nodAt + 0.5) nodAt = clock + 0.9 + rhythm.random() * 2;
      lookPitch = clock > nodAt ? 0.2 : -0.07;
      lookRoll = Math.sin(clock * 0.45) * 0.09;
    }
    const lookLimit = activity === "failed" ? 1 - 0.6 * (1 - despair.at) : 1;
    settle(lean, leanTarget + breath, 5, dt);
    settle(twist, isMousing ? 0.13 : rhythm.drift * 0.02, 5, dt);
    settle(sway, isMousing ? 0.07 : rhythm.drift * 0.015, 4, dt);
    settle(headYaw, lookYaw * lookLimit, neckSpeed, dt);
    settle(headPitch, lookPitch, neckSpeed + 2, dt);
    settle(headRoll, lookRoll, neckSpeed, dt);
  };

  const placeTrunk = (activity: DeskActivity): void => {
    pivot.rotation.set(lean.at, twist.at, sway.at, HAND_ORDER);
    hipPoint.set(0, ROBOT.hipY, 0).applyQuaternion(pivot.quaternion);
    pivot.position.set(-hipPoint.x, ROBOT.hipY - hipPoint.y, -hipPoint.z);
    head.rotation.set(headPitch.at - lean.at * 0.6, headYaw.at, headRoll.at, HAND_ORDER);
    const swing = activity === "resting" ? 0.13 : 0.03;
    for (let i = 0; i < 2; i += 1) {
      const thigh = THIGH_PITCH - lean.at;
      thighs[i]!.rotation.x = thigh;
      knees[i]!.rotation.x = -THIGH_PITCH - 0.12 + Math.sin(clock * 1.7 + i * Math.PI) * swing;
    }
  };

  const placeHand = (arm: Arm, activity: DeskActivity, dt: number): void => {
    const isTyping = activity === "typing" && hands.at > 0.93;
    const key = rhythm.hands[arm.side];
    settle(arm.keyX, isTyping ? key.column : arm.sign * homeColumn, 26, dt);
    settle(arm.keyZ, isTyping ? key.row : 2, 26, dt);
    const isTapping = isTyping || (activity === "waiting" && hands.at > 0.93);
    settle(arm.indexPress, isTapping && key.isIndexDown ? 1 : 0, 62, dt);
    settle(arm.fingersPress, isTapping && key.isFingersDown ? 1 : 0, 62, dt);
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

    arm.index.quaternion.setFromAxisAngle(X_AXIS, arm.indexPress.at * FINGER_PRESS - arm.fingersPress.at * 0.05);
    arm.fingers.quaternion.setFromAxisAngle(X_AXIS, arm.fingersPress.at * FINGER_PRESS - arm.indexPress.at * 0.05);
    reachWith(arm, pivot);
  };

  const pose = (activity: DeskActivity, speakerYaw: number, dt: number): void => {
    moveChair(activity, speakerYaw, dt);
    moveTrunk(activity, dt);
    settle(mouse, activity === "typing" && rhythm.isOnMouse ? 1 : 0, 8, dt);
    const forward = chairBehindSeat * Math.cos(yaw.at) - chairBehindSeat - scoot.at;
    const aside = chairBehindSeat * Math.sin(yaw.at);
    root.position.set(seat.x + aside * facing, rootY, seat.z + forward * facing);
    root.rotation.y = seat.yaw + yaw.at;
    placeTrunk(activity);
    for (const arm of arms) placeHand(arm, activity, dt);
  };

  const springs: DeskSprings = { hands, despair, scoot, yaw, lean, sway, twist, mouse, headYaw, headPitch, headRoll };
  pose("resting", 0, 0);
  return {
    springs,
    get yaw() {
      return yaw.at;
    },
    get scoot() {
      return scoot.at;
    },
    get isShifting() {
      return (
        Math.abs(scoot.speed) > 0.01 ||
        Math.abs(hands.speed) > 0.02 ||
        Math.abs(despair.speed) > 0.02 ||
        Math.abs(yaw.speed) > 0.12
      );
    },
    get isRolledBack() {
      return scoot.at > ROLL_BACK * 0.9;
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
      scoot.at = ROLL_BACK;
      pose("resting", 0, 0);
    },
  };
}
