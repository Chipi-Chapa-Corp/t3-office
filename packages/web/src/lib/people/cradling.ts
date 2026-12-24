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
const LIES = { below: 0.33, ahead: 0.25, tilt: -0.3 } as const;
const HANDS: readonly [right: Grip, left: Grip] = [
  { at: [-0.01, -0.004, -0.088], palm: [0, 1, 0], fingers: [-0.45, 0, 0.89], fold: 0.25 },
  { at: [-0.01, -0.004, 0.062], palm: [0, 1, 0], fingers: [-0.45, 0, -0.89], fold: 0.25 },
];

const [spot, away] = [new THREE.Vector3(), new THREE.Vector3()];
const [lying, held, inArms] = [new THREE.Quaternion(), new THREE.Quaternion(), new THREE.Matrix4()];
const acrossTheChest = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(LIES.tilt, Math.PI / 2, 0, "YXZ"));
const whole = new THREE.Vector3(1, 1, 1);

export class Cradling {
  readonly place = new THREE.Matrix4();
  #taken = 0;
  #grip = 0;

  get isActive(): boolean {
    return this.#grip > 0;
  }

  get lifted(): number {
    return smooth(HAS_HER, 1, this.#taken);
  }

  step(isCarrying: boolean, dt: number): void {
    this.#grip = isCarrying ? 1 : Math.max(0, this.#grip - dt / LETS_GO);
    if (isCarrying) this.#taken = Math.min(1, this.#taken + dt / TAKES);
    else if (this.#grip === 0) this.#taken = 0;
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
    inArms.copy(frameOf(spine, body.scale)).multiply(this.place.copy(acrossTheChest).setPosition(0, away.y - LIES.below, away.z));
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
