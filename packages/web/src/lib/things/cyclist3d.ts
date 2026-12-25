import * as THREE from "three";
import { turnAbout } from "../bodySway3d.ts";
import { bendLeg, turnBetween } from "../gait3d.ts";
import { type BearerBody, foldFingers, graspWithArm } from "./bearerBody.ts";
import { HEAVY } from "./heavy.ts";
import type { Rider, RideStep } from "./rider.ts";
import { AT_REST, type Seat, type ThingMotion } from "./thing.ts";

const DEEPEST_LEAN = 0.52;
const WIDEST_STEER = 0.6;
const SETTLE = 9;
const SLOWEST = 0.4;
const COASTING = -1.2;
const BACK = 0.27;
const REACHES = 0.4;
const SHOULDERS_TURN = 0.8;
const LEVEL_HEAD = 0.8;
const BALL_OF_FOOT = 0.085;
const PEDAL_HALF = 0.011;
const TOES = 0.14;
export const ROUND_THE_BAR = 0.8;
const SIDES = [-1, 1] as const;
const RIGHT = new THREE.Vector3(1, 0, 0);

const target = new THREE.Vector3();
const bar = { palm: new THREE.Vector3(), fingers: new THREE.Vector3() };
const steering = new THREE.Vector3();
const swivel = new THREE.Quaternion();
const undo = new THREE.Matrix4();
const turn = new THREE.Euler(0, 0, 0, "YXZ");

export class Cyclist implements Rider {
  readonly hasLanded = false;
  readonly matrix = new THREE.Matrix4();
  readonly #body: BearerBody;
  readonly #seat: Seat;
  #travel = 0;
  #pedalling = 0;
  #steer = 0;
  #lean = 0;
  #speed = 0;
  #push = 0;
  #slope = 0;
  #yaw: number;

  constructor(body: BearerBody, seat: Seat, yaw: number) {
    this.#body = body;
    this.#seat = seat;
    this.#yaw = yaw;
  }

  get motion(): ThingMotion {
    return { ...AT_REST, travel: this.#travel, pedalling: this.#pedalling, steer: this.#steer };
  }

  step({ distance, yaw, slope, dt }: RideStep): void {
    this.#slope = slope;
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

  pose(): void {
    const { gait, legs, arms, scale } = this.#body;
    const { root, bodyPivot, spine, neck, head } = gait;
    const { hip, grips, steering: [low, high], crank, crankLength, feetSpread } = this.#seat;
    const hipHeight = legs[0].hip.position.y;
    turn.set(this.#slope, this.#yaw, -this.#lean);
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
        side * feetSpread,
        crank[1] + side * Math.cos(angle) * crankLength + sole * cos + BALL_OF_FOOT * sin,
        crank[0] + side * Math.sin(angle) * crankLength + sole * sin - BALL_OF_FOOT * cos,
      );
      bendLeg(leg, target.sub(leg.hip.position));
      leg.ankle.quaternion.copy(leg.hip.quaternion).multiply(leg.knee.quaternion).invert().multiply(swivel.setFromAxisAngle(RIGHT, toes));
    });

    const back = BACK + Math.abs(this.#steer) * REACHES;
    turnAbout(spine, hipHeight, back, this.#steer * SHOULDERS_TURN, 0);
    turnAbout(neck, head.position.y, -back * LEVEL_HEAD, this.#steer * (0.5 - SHOULDERS_TURN), this.#lean * LEVEL_HEAD);
    spine.updateMatrix();
    undo.copy(spine.matrix).invert();
    steering.set(0, high[1] - low[1], high[0] - low[0]).normalize();
    SIDES.forEach((side, i) => {
      const [forward, height, spread] = grips;
      target.set(side * spread, height - low[1], forward - low[0]).applyAxisAngle(steering, this.#steer);
      fromBicycle(target.x, target.y + low[1], target.z + low[0]);
      target.applyMatrix4(undo).sub(arms[i]!.shoulder.position);
      graspWithArm(arms[i]!, side, { at: target, palm: bar.palm.set(0, -1, 0).transformDirection(undo), fingers: bar.fingers.set(Math.sin(this.#steer), 0, Math.cos(this.#steer)).transformDirection(undo) });
      foldFingers(arms[i]!, side, ROUND_THE_BAR);
    });
    this.matrix.makeRotationFromEuler(turn).setPosition(root.position);
  }
}
