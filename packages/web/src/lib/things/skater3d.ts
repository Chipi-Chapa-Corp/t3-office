import * as THREE from "three";
import { turnAbout } from "../bodySway3d.ts";
import { bendLeg, turnBetween } from "../gait3d.ts";
import { type BearerBody, reachWithArm } from "./bearerBody.ts";
import { HEAVY } from "./heavy.ts";
import { trickAt } from "./skateTricks.ts";
import type { Rider, RideStep } from "./rider.ts";
import { AT_REST, type ThingMotion } from "./thing.ts";

export const DECK_TOP = 0.104;
const DEEPEST_LEAN = 0.5;
const BOARD_LEANS = 0.3;
const SETTLE = 9;
const SLOWEST = 0.4;
const COASTING = -0.8;
const TOO_STEEP_TO_PUSH = 0.3;
const PUSH_SECONDS = 0.72;
const PUSH_BLENDS = 5;
const SIDEWAYS = -1.25;
const PUSHING = -0.4;
const FEET = [{ forward: -0.25, turn: -1.4 }, { forward: 0.22, turn: -1.05 }] as const;
const KICK = { aside: -0.25, from: 0.24, to: -0.62, lands: 0.22, leaves: 0.62, lift: 0.1 } as const;
const BALL_OF_FOOT = 0.05;
const CROUCH = { standing: 0.07, fast: 0.1, fastAt: 15, tuck: 0.24, landing: 0.03, deepest: 0.3 } as const;
const NOSE = { perMetrePerSecond: -0.06, steepest: 0.5 } as const;
const HUNCH = { standing: 0.12, crouched: 1.5 } as const;
const HAND = { low: -0.42, wide: 0.24, ahead: 0.12, raised: 0.46, out: 0.36 } as const;
const IN_HAND = { forward: -0.72, height: 1.42 } as const;
const SIDES = [-1, 1] as const;
const UP = new THREE.Vector3(0, 1, 0);

const target = new THREE.Vector3();
const offset = new THREE.Vector3();
const turn = new THREE.Euler(0, 0, 0, "YXZ");
const frame = new THREE.Quaternion();
const stance = new THREE.Quaternion();
const sole = new THREE.Quaternion();
const flip = new THREE.Quaternion();

const mix = THREE.MathUtils.lerp;
const FORWARD = new THREE.Vector3(0, 0, 1);

export class Skater implements Rider {
  readonly matrix = new THREE.Matrix4();
  readonly #body: BearerBody;
  #travel = 0;
  #speed = 0;
  #push = 0;
  #pushing = 0;
  #pushed = 0;
  #lean = 0;
  #pitch = 0;
  #height: number;
  #climb = 0;
  #squash = 0;
  #isAloft = false;
  #hasLanded = false;
  #trick = trickAt(null);
  #yaw: number;

  constructor(body: BearerBody, yaw: number) {
    this.#body = body;
    this.#yaw = yaw;
    this.#height = body.gait.root.position.y;
  }

  get motion(): ThingMotion {
    return { ...AT_REST, travel: this.#travel, steer: this.#lean };
  }

  get hasLanded(): boolean {
    return this.#hasLanded;
  }

  step({ distance, yaw, slope, isAloft, signal, dt }: RideStep): void {
    const catchUp = 1 - Math.exp(-dt * SETTLE);
    const { y } = this.#body.gait.root.position;
    const speed = distance / dt;
    const turning = turnBetween(this.#yaw, yaw) / dt;
    const climb = (y - this.#height) / dt;
    this.#hasLanded = this.#isAloft && !isAloft;
    if (this.#hasLanded) this.#squash = Math.min(CROUCH.deepest, -this.#climb * CROUCH.landing);
    this.#isAloft = isAloft;
    this.#climb = isAloft ? climb : 0;
    this.#height = y;
    this.#yaw = yaw;
    this.#push += ((speed - this.#speed) / dt - this.#push) * catchUp;
    this.#speed += (speed - this.#speed) * catchUp;
    this.#squash *= 1 - catchUp;
    const lean = isAloft ? 0 : THREE.MathUtils.clamp(Math.atan((this.#speed * turning) / HEAVY), -DEEPEST_LEAN, DEEPEST_LEAN);
    this.#lean += (lean - this.#lean) * catchUp;
    const nose = THREE.MathUtils.clamp(climb * NOSE.perMetrePerSecond, -NOSE.steepest, NOSE.steepest);
    this.#pitch += ((isAloft ? nose : slope) - this.#pitch) * (1 - Math.exp(-dt * SETTLE * 2));
    const isPushing = !isAloft && this.#speed > SLOWEST && this.#push > COASTING && Math.abs(slope) < TOO_STEEP_TO_PUSH;
    this.#pushing += (Number(isPushing) - this.#pushing) * (1 - Math.exp(-dt * PUSH_BLENDS));
    this.#pushed = (this.#pushed + dt / PUSH_SECONDS) % 1;
    if (!isAloft) this.#travel += distance;
    this.#trick = trickAt(signal);
  }

  pose(): void {
    const { gait, legs, arms, scale } = this.#body;
    const { root, bodyPivot, spine, neck, head } = gait;
    const { roll, spin, hop, feet, tuck, arms: spread, inHand } = this.#trick;
    const air = Number(this.#isAloft);
    const crouch = Math.min(CROUCH.deepest, CROUCH.standing + CROUCH.fast * Math.min(1, this.#speed / CROUCH.fastAt) + this.#squash + CROUCH.tuck * tuck);
    const facing = mix(SIDEWAYS, PUSHING, this.#pushing);
    const hipHeight = legs[0].hip.position.y;

    frame.setFromEuler(turn.set(this.#pitch, this.#yaw + spin, -this.#lean * BOARD_LEANS));
    stance.setFromAxisAngle(FORWARD, -this.#lean * (1 - BOARD_LEANS)).multiply(sole.setFromAxisAngle(UP, facing));
    bodyPivot.quaternion.copy(frame).multiply(stance);
    offset.set(0, DECK_TOP + hop - crouch, this.#pushing * FEET[1].forward * 0.6);
    bodyPivot.position.copy(offset).applyQuaternion(frame).divideScalar(scale);
    stance.invert();

    SIDES.forEach((side, i) => {
      const leg = legs[i]!;
      const { forward, turn: toes } = FEET[i]!;
      const footTurn = i === 0 ? mix(toes, -0.15, this.#pushing) : mix(toes, -0.3, this.#pushing);
      target.set(0, DECK_TOP + feet + hop * (1 - inHand), forward);
      if (i === 0) this.#kick(target, this.#pushing);
      target.y += leg.soleHeight * scale;
      target.x -= Math.sin(footTurn) * BALL_OF_FOOT;
      target.z -= Math.cos(footTurn) * BALL_OF_FOOT;
      if (inHand > 0) target.lerp(offset.set(side * 0.03, DECK_TOP - 0.05 + leg.soleHeight * scale, side * 0.09), inHand);
      offset.copy(bodyPivot.position).multiplyScalar(scale).applyQuaternion(flip.copy(frame).invert());
      bendLeg(leg, target.sub(offset).applyQuaternion(stance).divideScalar(scale).sub(leg.hip.position));
      sole.setFromAxisAngle(UP, footTurn).premultiply(stance);
      leg.ankle.quaternion.copy(leg.hip.quaternion).multiply(leg.knee.quaternion).invert().multiply(sole);
    });

    const hunch = HUNCH.standing + crouch * HUNCH.crouched;
    const twist = -facing * 0.35;
    turnAbout(spine, hipHeight, hunch * (1 - inHand), twist, 0);
    turnAbout(neck, head.position.y, -hunch * 0.6 * (1 - inHand), -facing - twist, 0);
    const raise = Math.max(spread, air * 0.45);
    SIDES.forEach((side, i) => {
      reachWithArm(arms[i]!, target.set(side * mix(HAND.wide, HAND.raised, raise), mix(HAND.low, 0.04, raise), mix(HAND.ahead, 0.02, raise)).divideScalar(scale), side * HAND.out);
    });

    flip.setFromAxisAngle(FORWARD, roll);
    offset.set(0, DECK_TOP / 2 + hop, 0).applyQuaternion(frame);
    target.set(0, -DECK_TOP / 2, 0);
    if (inHand > 0) {
      flip.setFromEuler(turn.set(0, 0, (inHand * Math.PI) / 2));
      offset.lerp(new THREE.Vector3(0, IN_HAND.height, IN_HAND.forward).applyQuaternion(frame), inHand);
    }
    frame.multiply(flip);
    this.matrix.makeRotationFromQuaternion(frame).setPosition(target.applyQuaternion(frame).add(offset).add(root.position));
  }

  #kick(foot: THREE.Vector3, share: number): void {
    const p = this.#pushed;
    const { aside, from, to, lands, leaves, lift } = KICK;
    const isDown = p > lands && p < leaves;
    const forward = isDown ? mix(from, to, (p - lands) / (leaves - lands)) : p >= leaves ? mix(to, from, (p - leaves) / (1 - leaves)) : from;
    const height = isDown ? 0 : p >= leaves ? lift * (1 + Math.sin(((p - leaves) / (1 - leaves)) * Math.PI)) * ((p - leaves) / (1 - leaves)) : lift * (1 - p / lands);
    foot.lerp(offset.set(aside, height, forward), share);
  }
}
