import type { CatMood } from "@t3-office/protocol";
import * as THREE from "three";
import { type BearerBody, makeRoom } from "../things/bearerBody.ts";
import { frameOf, grasp } from "../things/holding.ts";
import type { Grip } from "../things/thing.ts";
import { SIDES } from "./anatomy.ts";
import { crouchTo, stepTowards } from "./crouching.ts";
import { smooth } from "./form.ts";

const TAKES = 1;
const LETS_GO = 0.35;
const HAS_HER = 0.42;
const FALLS_ASLEEP = 3;
const STIRS = 0.6;
const LIES = { aside: 0.025, below: 0.3, ahead: 0.19, sinks: 0.02 } as const;
const HANDS: readonly [right: Grip, left: Grip] = [
  { at: [-0.03, 0.14, 0.093], palm: [1, -1.24, -0.39], fingers: [0.34, -0.55, 0.96], fold: 0.15 },
  { at: [-0.087, -0.007, -0.036], palm: [0.77, 1, -0.5], fingers: [0.32, -0.16, -1], fold: 0.35 },
];

const [spot, away] = [new THREE.Vector3(), new THREE.Vector3()];
const [lying, held, inArms] = [new THREE.Quaternion(), new THREE.Quaternion(), new THREE.Matrix4()];
const acrossTheChest = new THREE.Matrix4().makeRotationY(Math.PI / 2);
const whole = new THREE.Vector3(1, 1, 1);

const towards = (share: number, isWanted: boolean, step: number) => Math.min(1, Math.max(0, share + (isWanted ? step : -step)));

export class Cradling {
  readonly place = new THREE.Matrix4();
  #dozing = 0;
  #stirring = 0;
  #taken = 0;
  #grip = 0;

  get isActive(): boolean {
    return this.#grip > 0;
  }

  get lifted(): number {
    return smooth(HAS_HER, 1, this.#taken);
  }

  get asleep(): number {
    return smooth(0, 1, this.#dozing);
  }

  get restless(): number {
    return smooth(0, 1, this.#stirring);
  }

  step(mood: CatMood | null, dt: number): void {
    this.#grip = mood ? 1 : Math.max(0, this.#grip - dt / LETS_GO);
    if (mood) this.#taken = Math.min(1, this.#taken + dt / TAKES);
    else if (this.#grip === 0) this.#taken = 0;
    this.#dozing = towards(this.#dozing, mood === "asleep", dt / FALLS_ASLEEP);
    this.#stirring = towards(this.#stirring, mood === "restless", dt / STIRS);
  }

  stepUp(position: THREE.Vector3, bed: THREE.Matrix4): void {
    stepTowards(position, spot.setFromMatrixPosition(bed), this.#reaches());
  }

  pose(body: BearerBody, bed: THREE.Matrix4): void {
    if (!this.isActive) return;
    crouchTo(body, spot.setFromMatrixPosition(bed), this.#reaches());
    const { spine } = body.gait;
    const [{ shoulder }] = body.arms;
    makeRoom(body.girth, away.set(0, shoulder.position.y, LIES.ahead / body.scale)).multiplyScalar(body.scale);
    inArms.copy(frameOf(spine, body.scale)).multiply(this.place.copy(acrossTheChest).setPosition(LIES.aside, away.y - LIES.below - LIES.sinks * this.asleep, away.z));
    const { lifted } = this;
    held.setFromRotationMatrix(inArms);
    lying.setFromRotationMatrix(bed).slerp(held, lifted);
    this.place.compose(spot.lerp(away.setFromMatrixPosition(inArms), lifted), lying, whole);
    const share = smooth(0, HAS_HER, this.#taken) * smooth(0, 1, this.#grip);
    SIDES.forEach((side, i) => grasp(body, side, this.place, HANDS[i]!, share));
  }

  #reaches(): number {
    return smooth(0, HAS_HER, this.#taken) * (1 - this.lifted);
  }
}
