import * as THREE from "three";
import { turnAbout } from "../bodySway3d.ts";
import { bendLeg, type GaitBody, type Leg, measureLeg, turnBetween } from "../gait3d.ts";
import type { Seat, ThingMotion } from "./thing.ts";

const HEAVY = 20.5;
const DEEPEST_LEAN = 0.52;
const WIDEST_STEER = 0.75;
const SETTLE = 9;
const SLOWEST = 0.4;
const COASTING = -1.2;
const BACK = 0.24;
const LEVEL_HEAD = 0.8;
const BALL_OF_FOOT = 0.085;
const PEDAL_HALF = 0.011;
const TOES = 0.14;
const ELBOWS_OUT = 0.4;
const STRETCHED = 0.995;
const SIDES = [-1, 1] as const;
const RIGHT = new THREE.Vector3(1, 0, 0);

interface Arm {
  readonly shoulder: THREE.Object3D;
  readonly elbow: THREE.Object3D;
  readonly hand: THREE.Object3D;
}

export interface CyclistBody {
  readonly gait: GaitBody;
  readonly legs: readonly [Leg, Leg];
  readonly arms: readonly [Arm, Arm];
  readonly scale: number;
}

const target = new THREE.Vector3();
const bent = new THREE.Vector3();
const swivel = new THREE.Quaternion();
const undo = new THREE.Matrix4();
const turn = new THREE.Euler(0, 0, 0, "YXZ");

export function findCyclistBody(gait: GaitBody): CyclistBody {
  const joint = (name: string) => gait.root.getObjectByName(name)!;
  const arm = (side: string): Arm => ({ shoulder: joint(`${side}ArmPivot`), elbow: joint(`${side}ElbowPivot`), hand: joint(`${side}HandAttach`) });
  return {
    gait,
    legs: [measureLeg(gait.legs[0]), measureLeg(gait.legs[1])],
    arms: [arm("Left"), arm("Right")],
    scale: gait.bodyPivot.getWorldScale(target).y,
  };
}

export function reachWithArm({ shoulder, elbow, hand }: Arm, spot: THREE.Vector3, outwards: number): void {
  const [upper, fore] = [elbow.position, hand.position];
  const [a, b] = [Math.hypot(upper.y, upper.z), Math.hypot(fore.y, fore.z)];
  const distance = Math.min(spot.length(), (a + b) * STRETCHED);
  const between = Math.acos(THREE.MathUtils.clamp((distance * distance - a * a - b * b) / (2 * a * b), -1, 1));
  const bend = between - Math.atan2(fore.z, -fore.y) + Math.atan2(upper.z, -upper.y);
  elbow.rotation.set(-bend, 0, 0);
  bent.copy(fore).applyEuler(elbow.rotation).add(upper).normalize();
  spot.normalize();
  shoulder.quaternion.setFromUnitVectors(bent, spot).premultiply(swivel.setFromAxisAngle(spot, outwards));
}

export class Cyclist {
  readonly matrix = new THREE.Matrix4();
  readonly #body: CyclistBody;
  readonly #seat: Seat;
  #travel = 0;
  #pedalling = 0;
  #steer = 0;
  #lean = 0;
  #speed = 0;
  #push = 0;
  #yaw: number;

  constructor(body: CyclistBody, seat: Seat, yaw: number) {
    this.#body = body;
    this.#seat = seat;
    this.#yaw = yaw;
  }

  get motion(): ThingMotion {
    return { travel: this.#travel, pedalling: this.#pedalling, steer: this.#steer, stands: false };
  }

  step(distance: number, yaw: number, dt: number): void {
    const catchUp = 1 - Math.exp(-dt * SETTLE);
    const turning = turnBetween(this.#yaw, yaw) / dt;
    const speed = distance / dt;
    this.#yaw = yaw;
    this.#push += ((speed - this.#speed) / dt - this.#push) * catchUp;
    this.#speed += (speed - this.#speed) * catchUp;
    const rolling = Math.max(SLOWEST, this.#speed);
    const lean = THREE.MathUtils.clamp(Math.atan((rolling * turning) / HEAVY), -DEEPEST_LEAN, DEEPEST_LEAN);
    const steer = THREE.MathUtils.clamp(Math.atan((this.#seat.wheelBase * turning) / rolling), -WIDEST_STEER, WIDEST_STEER);
    this.#lean += (lean - this.#lean) * catchUp;
    this.#steer += (steer - this.#steer) * catchUp;
    this.#travel += distance;
    if (this.#speed > SLOWEST && this.#push > COASTING) this.#pedalling += (distance / this.#seat.metresPerPedalTurn) * Math.PI * 2;
  }

  sit(slope: number): void {
    const { gait, legs, arms, scale } = this.#body;
    const { root, bodyPivot, spine, neck, head } = gait;
    const { hip, grips, crank, crankLength, pedalSpread } = this.#seat;
    const hipHeight = legs[0].hip.position.y;
    turn.set(slope, this.#yaw, -this.#lean);
    bodyPivot.quaternion.setFromEuler(turn);
    bodyPivot.position.set(0, hip[1] - hipHeight * scale, hip[0]).applyEuler(turn).divideScalar(scale);
    const fromBicycle = (side: number, height: number, forward: number) =>
      target.set(side, height - hip[1] + hipHeight * scale, forward - hip[0]).divideScalar(scale);

    SIDES.forEach((side, i) => {
      const leg = legs[i]!;
      const angle = this.#pedalling;
      const toes = TOES + 0.16 * side * Math.sin(angle);
      const [sin, cos] = [Math.sin(toes), Math.cos(toes)];
      const sole = leg.soleHeight * scale + PEDAL_HALF;
      fromBicycle(
        side * pedalSpread,
        crank[1] + side * Math.cos(angle) * crankLength + sole * cos + BALL_OF_FOOT * sin,
        crank[0] + side * Math.sin(angle) * crankLength + sole * sin - BALL_OF_FOOT * cos,
      );
      bendLeg(leg, target.sub(leg.hip.position));
      leg.ankle.quaternion.copy(leg.hip.quaternion).multiply(leg.knee.quaternion).invert().multiply(swivel.setFromAxisAngle(RIGHT, toes));
    });

    turnAbout(spine, hipHeight, BACK, 0, 0);
    turnAbout(neck, head.position.y, -BACK * LEVEL_HEAD, this.#steer * 0.5, this.#lean * LEVEL_HEAD);
    spine.updateMatrix();
    undo.copy(spine.matrix).invert();
    SIDES.forEach((side, i) => {
      const [forward, height, spread] = grips;
      fromBicycle(side * spread * Math.cos(this.#steer), height, forward - side * spread * Math.sin(this.#steer));
      reachWithArm(arms[i]!, target.applyMatrix4(undo).sub(arms[i]!.shoulder.position), side * ELBOWS_OUT);
    });
    this.matrix.makeRotationFromEuler(turn).setPosition(root.position);
  }

  getOff(): void {
    const { bodyPivot, spine, neck } = this.#body.gait;
    bodyPivot.rotation.set(0, this.#yaw, 0);
    bodyPivot.position.set(0, 0, 0);
    for (const part of [spine, neck]) turnAbout(part, 0, 0, 0, 0);
    for (const { ankle, hip, knee } of this.#body.legs) for (const joint of [ankle, hip, knee]) joint.rotation.set(0, 0, 0);
  }
}
