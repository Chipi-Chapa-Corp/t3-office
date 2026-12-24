import { CHAIR_ROLL_BACK, ROBOT_HIP_Y } from "@t3-office/protocol";
import { createDeskRhythm, type DeskRhythm } from "../../web/src/lib/deskRhythm.ts";
import type { ACTIVITIES } from "./format.ts";
import { Quat, Vec } from "./twinVector.ts";

export type Activity = (typeof ACTIVITIES)[number];

export interface Seating {
  readonly seed: number;
  readonly z: number;
  readonly rotY: number;
  readonly head: Vec;
  readonly seatToDesk: number;
  readonly chairBehindSeat: number;
  readonly rootY: number;
  readonly deskScaleX: number;
  readonly deskScaleZ: number;
  readonly robotScale: number;
  readonly hasSideMonitors: boolean;
}

export interface ArmBones {
  readonly shoulder: Vec;
  readonly upper: number;
  readonly lower: number;
}

const DESK_MODEL = {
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
const FULL_TURN = Math.PI * 2;
const FINGERTIP = new Vec(0, -0.128, -0.024);

class Spring {
  speed = 0;
  constructor(public at = 0) {}

  settle(target: number, stiffness: number, dt: number): void {
    this.settleWith(target, stiffness, Math.exp(-stiffness * dt), dt);
  }

  settleWith(target: number, stiffness: number, decay: number, dt: number): void {
    const offset = this.at - target;
    const drift = (this.speed + stiffness * offset) * dt;
    this.speed = (this.speed - stiffness * drift) * decay;
    this.at = target + (offset + drift) * decay;
  }

  wobble(stiffness: number, dt: number): void {
    const damping = stiffness * 0.3;
    const pace = Math.sqrt(stiffness * stiffness - damping * damping);
    const decay = Math.exp(-damping * dt);
    const cos = Math.cos(pace * dt);
    const sin = Math.sin(pace * dt);
    const { at, speed } = this;
    this.at = decay * (at * cos + ((speed + damping * at) / pace) * sin);
    this.speed = decay * (speed * cos - ((damping * speed + stiffness * stiffness * at) / pace) * sin);
  }
}

function ease(value: number): number {
  const t = Math.min(1, Math.max(0, value));
  return t * t * (3 - 2 * t);
}

class Arm {
  readonly sign: number;
  readonly keyX: Spring;
  readonly keyZ = new Spring(2);
  readonly indexPress = new Spring();
  readonly fingersPress = new Spring();
  readonly lift = new Spring();
  readonly lap: Vec;
  readonly ready: Vec;
  readonly temple: Vec;
  readonly cheer: Vec;
  readonly elbowOut: Vec;
  readonly lapTurn: Quat;
  readonly keysTurn: Quat;
  readonly mouseTurn: Quat;
  readonly templeTurn: Quat;
  readonly cheerTurn: Quat;
  readonly shoulder = new Quat();
  readonly elbow = new Quat();
  readonly hand = new Quat();
  readonly index = new Quat();
  readonly fingers = new Quat();

  constructor(
    readonly side: "Left" | "Right",
    readonly bones: ArmBones,
    homeColumn: number,
  ) {
    const sign = side === "Left" ? -1 : 1;
    this.sign = sign;
    this.keyX = new Spring(sign * homeColumn);
    this.lap = new Vec(sign * 0.165, 0.435, 0.195);
    this.ready = new Vec(sign * 0.2, 0.655, 0.25);
    this.temple = new Vec(sign * 0.355, 0.1, 0.035);
    this.cheer = new Vec(sign * 0.4, 0.83, 0.07);
    this.elbowOut = new Vec(sign * 0.95, -0.42, -0.22).normalize();
    this.lapTurn = new Quat().fromYXZ(0.42 - Math.PI / 2, sign * -0.1, 0);
    this.keysTurn = new Quat().fromYXZ(0.42 - Math.PI / 2, sign * -0.12, 0);
    this.mouseTurn = new Quat().fromYXZ(0.25 - Math.PI / 2, sign * 0.12, 0);
    this.templeTurn = new Quat().fromYXZ(0.1, sign * (Math.PI / 2 - 0.15), Math.PI - sign * 0.12);
    this.cheerTurn = new Quat().fromYXZ(0.15, 0, Math.PI + sign * 0.35);
  }
}

const hip = new Vec();
const deskPoint = new Vec();
const otherPoint = new Vec();
const wrist = new Vec();
const wristTurn = new Quat();
const heldTurn = new Quat();
const tilt = new Quat();
const reach = new Vec();
const bend = new Vec();
const upperDirection = new Vec();
const lowerDirection = new Vec();
const hinge = new Vec();
const boneY = new Vec();
const boneZ = new Vec();
const upperTurn = new Quat();
const lowerTurn = new Quat();

function aimBone(target: Quat, direction: Vec): void {
  boneY.copy(direction).scale(-1);
  target.fromBasis(hinge, boneY, boneZ.cross(hinge, boneY));
}

export class Worker {
  readonly root = new Vec();
  rootYaw = 0;
  readonly body = new Vec();
  readonly bodyTurn = new Quat();
  headY = 0;
  readonly headTurn = new Quat();
  thigh = 0;
  readonly knees = [0, 0];
  readonly arms: readonly [Arm, Arm];
  turned = 0;
  readonly scoot = new Spring(CHAIR_ROLL_BACK);
  readonly bounce = new Spring();
  readonly #seating: Seating;
  readonly #facing: number;
  readonly #homeColumn: number;
  readonly #rhythm: DeskRhythm;
  readonly #hands = new Spring(LAP);
  readonly #despair = new Spring();
  readonly #yaw = new Spring();
  readonly #lean = new Spring(-0.1);
  readonly #sway = new Spring();
  readonly #twist = new Spring();
  readonly #mouse = new Spring();
  readonly #headYaw = new Spring();
  readonly #headPitch = new Spring();
  readonly #headRoll = new Spring();
  readonly #energy = new Spring();
  readonly #recoil = new Spring();
  readonly #windUp = new Spring();
  readonly #cheer = new Spring();
  readonly #spin = new Spring();
  readonly #tempo: number;
  #groove: number;
  #hasWorked = false;
  #cheerLeft = 0;
  #recoilIn = Infinity;
  #clock: number;

  constructor(seating: Seating, [left, right]: readonly [ArmBones, ArmBones]) {
    const columnWidth = DESK_MODEL.keyPitchX * seating.deskScaleX;
    const homeColumn = Math.round(0.122 / columnWidth);
    const innerColumn = Math.ceil(0.098 / columnWidth);
    this.#seating = seating;
    this.#facing = Math.cos(seating.rotY);
    this.#homeColumn = homeColumn;
    this.#rhythm = createDeskRhythm(seating.seed, { homeColumn, innerColumn, lastColumn: DESK_MODEL.lastColumn });
    this.arms = [new Arm("Left", left, homeColumn), new Arm("Right", right, homeColumn)];
    this.#tempo = 13.5 + seating.seed * 4;
    this.#groove = seating.seed * FULL_TURN;
    this.#clock = seating.seed * 97;
    this.#pose("resting", 0);
  }

  step(dt: number, activity: Activity): void {
    this.#clock += dt;
    const canType = this.#hands.at > 0.93 && this.#despair.at < 0.05;
    const isTapping = canType && (activity === "typing" || activity === "waiting");
    this.#rhythm.step(dt, isTapping ? activity : "idle", this.#mouse.at);
    this.#pose(activity, dt);
  }

  #pose(activity: Activity, dt: number): void {
    this.#moveChair(activity, dt);
    this.#feelRhythm(activity, dt);
    this.#moveTrunk(activity, dt);
    this.#mouse.settle(activity === "typing" && this.#rhythm.isOnMouse ? 1 : 0, 8, dt);
    const { chairBehindSeat: behind, rootY, z, rotY } = this.#seating;
    const forward = behind * Math.cos(this.turned) - behind - this.scoot.at;
    const aside = behind * Math.sin(this.turned);
    this.root.set(aside * this.#facing, rootY + this.bounce.at, z + forward * this.#facing);
    this.rootYaw = rotY + this.turned;
    const isTyping = activity === "typing" && this.#hands.at > 0.93;
    for (const { side, lift } of this.arms) {
      const target = isTyping ? this.#rhythm.hands[side].lift : 0;
      lift.settle(target, target > 1.5 ? 16 : 62, dt);
    }
    this.#placeTrunk(activity);
    const slow = Math.exp(-34 * dt);
    const quick = Math.exp(-110 * dt);
    this.#placeHand(this.arms[0], activity, dt, slow, quick);
    this.#placeHand(this.arms[1], activity, dt, slow, quick);
  }

  #toSeatFrame(point: Vec, deskX: number, y: number, deskZ: number): void {
    const { deskScaleX, deskScaleZ, seatToDesk, chairBehindSeat, rootY, robotScale } = this.#seating;
    const cos = Math.cos(this.turned);
    const sin = Math.sin(this.turned);
    const x = -deskX * deskScaleX - sin * chairBehindSeat;
    const z = seatToDesk - deskZ * deskScaleZ + chairBehindSeat + this.scoot.at - cos * chairBehindSeat;
    point.set(x * cos - z * sin, y - rootY - this.bounce.at, x * sin + z * cos).scale(1 / robotScale);
  }

  #moveChair(activity: Activity, dt: number): void {
    const isResting = activity === "resting";
    const canRollIn = this.#hands.at > READY - 0.08 && Math.abs(this.#yaw.at) < 0.06 && this.#spin.at < 0.05;
    const canRollOut = this.#hands.at < READY + 0.1 && this.#despair.at < 0.1;
    const isRolledIn = this.scoot.at < 0.06;
    const isRolledOut = this.scoot.at > CHAIR_ROLL_BACK * 0.72;
    const wants = activity === "failed" ? READY : isResting ? LAP : KEYS;
    let target = this.#cheerLeft > 0 || this.#cheer.at > 0.12 ? READY : wants;
    if (wants === KEYS && (!isRolledIn || this.#despair.at > 0.12)) target = READY;
    if (wants === LAP && (!isRolledOut || this.#despair.at > 0.12)) target = READY;
    this.#hands.settle(target, 9, dt);
    const isReady = Math.abs(this.#hands.at - READY) < 0.06;
    this.#despair.settle(activity === "failed" && isReady && this.#cheer.at < 0.05 ? 1 : 0, 6.5, dt);

    if (activity === "typing") this.#hasWorked = true;
    if (!isResting) this.#cheerLeft = 0;
    else if (this.#hasWorked && isRolledOut && isReady) {
      this.#hasWorked = false;
      this.#cheerLeft = 1.7;
      this.#spin.at += FULL_TURN;
    }
    this.#cheerLeft -= dt;
    this.#cheer.settle(this.#cheerLeft > 0 && isRolledOut ? 1 : 0, 9, dt);
    this.#spin.settle(0, 3.4, dt);

    let scootTarget = this.scoot.at;
    if (!isResting) scootTarget = canRollIn ? 0 : CHAIR_ROLL_BACK;
    else if (canRollOut) scootTarget = CHAIR_ROLL_BACK;
    this.scoot.settle(scootTarget, 6, dt);

    const yaw = this.#yaw;
    const yawTarget = isResting && isRolledOut ? Math.sin(this.#clock * 0.42) * 0.2 : 0;
    const turn = Math.atan2(Math.sin(yawTarget - yaw.at), Math.cos(yawTarget - yaw.at));
    yaw.settle(yaw.at + turn, isResting ? 2.4 : 5, dt);
    yaw.at = Math.atan2(Math.sin(yaw.at), Math.cos(yaw.at));
    this.turned = yaw.at + this.#spin.at;
  }

  #feelRhythm(activity: Activity, dt: number): void {
    const mood =
      activity === "typing"
        ? this.#rhythm.energy
        : activity === "failed"
          ? this.#despair.at * 0.85
          : activity === "waiting"
            ? 0.22
            : 0.16;
    this.#energy.settle(Math.max(mood, this.#cheer.at), 9, dt);
    this.#groove += dt * this.#tempo * (0.35 + 0.65 * this.#energy.at);
    if (this.#rhythm.hasSlammed) this.#recoilIn = 0.05;
    this.#recoilIn -= dt;
    if (this.#recoilIn <= 0) {
      this.#recoilIn = Infinity;
      this.#recoil.speed += 5;
      this.bounce.speed += 1.4;
    }
    this.#recoil.wobble(13, dt);
    this.bounce.speed += Math.cos(this.#groove * 2) * this.#energy.at * 23 * dt;
    this.bounce.wobble(24, dt);
    this.#windUp.settle(this.#rhythm.isWindingUp ? 1 : 0, 15, dt);
  }

  #moveTrunk(activity: Activity, dt: number): void {
    const { isOnMouse, isLookingDown, gaze } = this.#rhythm;
    const isMousing = activity === "typing" && isOnMouse;
    const side = this.#seating.hasSideMonitors ? 0.34 : 0.12;
    const clock = this.#clock;
    const beat = Math.sin(this.#groove);
    const slowBeat = Math.sin(this.#groove / 2);
    const power = this.#energy.at;
    const cheer = this.#cheer.at;
    const despair = this.#despair.at;
    const windUp = this.#windUp.at;
    let lean = Math.sin(clock * 1.5) * 0.008;
    let sway = beat * 0.11 * power;
    let yaw: number;
    let pitch: number;
    let roll: number;
    let neckSpeed: number;
    if (activity === "typing") {
      lean += 0.08 + power * 0.07 - windUp * 0.2;
      yaw = isLookingDown ? 0 : gaze * side + slowBeat * 0.16 * power;
      pitch = (isLookingDown ? 0.1 : -0.02) - Math.abs(beat) * 0.11 * power - windUp * 0.3;
      roll = beat * 0.04 * power + gaze * 0.05 * (1 - power);
      neckSpeed = 15;
    } else if (activity === "waiting") {
      lean += 0.03;
      yaw = Math.sin(clock * 0.6) * 0.6 + Math.sin(clock * 1.3) * 0.15;
      pitch = -0.06 + Math.sin(clock * 0.9) * 0.07;
      roll = Math.sin(clock * 0.75) * 0.13;
      neckSpeed = 5;
    } else if (activity === "failed") {
      lean += 0.13 + Math.sin(this.#groove / 3) * 0.07 * power;
      yaw = beat * 0.24 * ease(Math.sin(clock * 1.1) + 0.8) * despair;
      pitch = 0.14;
      roll = slowBeat * 0.08 * despair;
      sway = slowBeat * 0.09 * power;
      neckSpeed = 14;
    } else {
      lean -= 0.17 * (1 - cheer);
      yaw = Math.sin(clock * 0.31 + 1) * 0.42 * (1 - cheer);
      pitch = -0.02 + Math.abs(beat) * 0.09 - cheer * 0.14;
      roll = slowBeat * 0.09;
      neckSpeed = 9;
    }
    this.#lean.settle(lean, 9, dt);
    this.#twist.settle(isMousing ? 0.13 : slowBeat * 0.05 * power, 12, dt);
    this.#sway.settle(isMousing ? 0.07 : sway, 22, dt);
    this.#headYaw.settle(yaw, neckSpeed * 0.7, dt);
    this.#headPitch.settle(pitch, neckSpeed, dt);
    this.#headRoll.settle(roll, neckSpeed, dt);
  }

  #placeTrunk(activity: Activity): void {
    const lean = this.#lean.at;
    const recoil = this.#recoil.at;
    const pitch = lean - recoil * 0.45;
    this.bodyTurn.fromYXZ(pitch, this.#twist.at, this.#sway.at);
    hip.set(0, ROBOT_HIP_Y, 0).turn(this.bodyTurn);
    this.body.set(-hip.x, ROBOT_HIP_Y - hip.y, -hip.z);
    const highest = Math.min(1, Math.max(this.arms[0].lift.at, this.arms[1].lift.at));
    const dip = Math.max(0, -this.bounce.at);
    this.headY = this.#seating.head.y + highest * 0.038 + Math.abs(this.#headRoll.at) * 0.2 + dip * 0.5;
    this.headTurn.fromYXZ(
      this.#headPitch.at - lean * 0.6 + recoil * 0.5 - highest * 0.18,
      this.#headYaw.at,
      this.#headRoll.at,
    );
    const kick = activity === "resting" ? 0.22 : 0.05 + this.#energy.at * 0.32;
    this.thigh = THIGH_PITCH - pitch + Math.max(0, this.bounce.at) * 3.2;
    for (let side = 0; side < 2; side += 1) {
      this.knees[side] = -THIGH_PITCH - 0.16 - recoil * 0.9 + Math.sin(this.#groove + side * Math.PI) * kick;
    }
  }

  #placeHand(arm: Arm, activity: Activity, dt: number, slow: number, quick: number): void {
    const isTyping = activity === "typing" && this.#hands.at > 0.93;
    const isTapping = isTyping || (activity === "waiting" && this.#hands.at > 0.93);
    const key = this.#rhythm.hands[arm.side];
    arm.keyX.settleWith(isTyping ? key.column : arm.sign * this.#homeColumn, 34, slow, dt);
    arm.keyZ.settleWith(isTyping ? key.row : 2, 34, slow, dt);
    arm.indexPress.settleWith(isTapping && key.isIndexDown ? 1 : 0, 110, quick, dt);
    arm.fingersPress.settleWith(isTapping && key.isFingersDown ? 1 : 0, 110, quick, dt);
    const press = Math.max(arm.indexPress.at, arm.fingersPress.at);

    const { keyRowsZ, keyTopY, keyRowDrop, keyPitchX, mouseX, mouseFingersY, mouseFingersZ } = DESK_MODEL;
    const row = Math.min(4, Math.max(0, arm.keyZ.at));
    const rowDepth = keyRowsZ[0] + (keyRowsZ[4] - keyRowsZ[0]) * (row / 4);
    const hover = 0.024 * this.#seating.robotScale;
    this.#toSeatFrame(deskPoint, -arm.keyX.at * keyPitchX, keyTopY - row * keyRowDrop + hover - press * 0.02, rowDepth);
    deskPoint.sub(otherPoint.copy(FINGERTIP).turn(arm.keysTurn));
    deskPoint.y += arm.lift.at * 0.095;
    wristTurn.copy(arm.keysTurn).then(tilt.aroundX(Math.min(1, arm.lift.at) * -0.3));

    if (arm.side === "Left" && this.#mouse.at > 0.001) {
      const onMouse = ease(this.#mouse.at);
      this.#toSeatFrame(otherPoint, mouseX, mouseFingersY + hover, mouseFingersZ);
      otherPoint.sub(wrist.copy(FINGERTIP).turn(arm.mouseTurn));
      deskPoint.lerp(otherPoint, onMouse);
      deskPoint.y += Math.sin(onMouse * Math.PI) * 0.035;
      wristTurn.slerp(arm.mouseTurn, onMouse);
    }

    const landing = ease((this.#hands.at - READY) / (KEYS - READY));
    const raising = ease(this.#hands.at / READY);
    wrist.copy(arm.lap).lerp(arm.ready, raising).lerp(deskPoint, landing);
    wrist.y += Math.sin(landing * Math.PI) * 0.02;
    if (raising < 1) wristTurn.slerp(arm.lapTurn, 1 - raising);

    const { body, bodyTurn } = this;
    if (this.#despair.at > 0.001) {
      const grip = ease(this.#despair.at);
      const { x, z } = this.#seating.head;
      heldTurn.copy(bodyTurn).then(this.headTurn);
      deskPoint.copy(arm.temple).turn(heldTurn).add(otherPoint.set(x, this.headY, z).turn(bodyTurn)).add(body);
      wrist.lerp(deskPoint, grip);
      wrist.x += arm.sign * Math.sin(grip * Math.PI) * 0.14;
      wrist.y -= Math.sin(grip * Math.PI) * 0.05;
      wristTurn.slerp(heldTurn.then(arm.templeTurn), grip * grip);
    }

    if (this.#cheer.at > 0.001) {
      const joy = ease(this.#cheer.at);
      deskPoint.copy(arm.cheer).turn(bodyTurn).add(body);
      deskPoint.y += Math.sin(this.#groove * 2 + arm.sign) * 0.03;
      wrist.lerp(deskPoint, joy);
      wrist.x += arm.sign * Math.sin(joy * Math.PI) * 0.12;
      wristTurn.slerp(heldTurn.copy(bodyTurn).then(arm.cheerTurn), joy);
    }

    arm.index.aroundX(arm.indexPress.at * 0.4 - arm.fingersPress.at * 0.05);
    arm.fingers.aroundX(arm.fingersPress.at * 0.4 - arm.indexPress.at * 0.05);
    this.#reachWith(arm);
  }

  #reachWith(arm: Arm): void {
    const { shoulder, upper, lower } = arm.bones;
    reach.copy(wrist).sub(otherPoint.copy(shoulder).turn(this.bodyTurn).add(this.body));
    const distance = Math.min(reach.length(), (upper + lower) * 0.985);
    reach.normalize();
    const along = (upper * upper - lower * lower + distance * distance) / (2 * distance);
    const aside = Math.sqrt(upper * upper - along * along);
    bend.copy(reach).scale(-arm.elbowOut.dot(reach)).add(arm.elbowOut).normalize();
    upperDirection.copy(reach).scale(along).add(bend.scale(aside));
    lowerDirection.copy(reach).scale(distance).sub(upperDirection).normalize();
    upperDirection.normalize();
    hinge.cross(lowerDirection, upperDirection).normalize();
    aimBone(upperTurn, upperDirection);
    aimBone(lowerTurn, lowerDirection);
    arm.shoulder.copy(this.bodyTurn).invert().then(upperTurn);
    arm.elbow.copy(upperTurn).invert().then(lowerTurn);
    arm.hand.copy(lowerTurn).invert().then(wristTurn);
  }
}
