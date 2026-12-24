import * as THREE from "three";
import type { BearerBody } from "./bearerBody.ts";

const SECONDS = 0.45;
const FURTHEST = 2.5;
const OVER_THE_SADDLE = new THREE.Euler();
const [ASIDE, BACK] = [1.6, 0.6];

const swing = new THREE.Quaternion();

class Pose {
  readonly at = new THREE.Vector3(NaN);
  readonly turn = new THREE.Quaternion();

  isOn({ position, quaternion }: THREE.Object3D): boolean {
    return this.at.equals(position) && this.turn.equals(quaternion);
  }

  read({ position, quaternion }: THREE.Object3D): this {
    this.at.copy(position);
    this.turn.copy(quaternion);
    return this;
  }
}

class BlendedJoint {
  readonly joint: THREE.Object3D;
  readonly start: Pose;
  readonly #own = new Pose();
  readonly #shown = new Pose();

  constructor(joint: THREE.Object3D) {
    this.joint = joint;
    this.start = new Pose().read(joint);
  }

  show(share: number, swung: THREE.Quaternion | null): void {
    const { joint, start } = this;
    if (!this.#shown.isOn(joint)) this.#own.read(joint);
    joint.quaternion.copy(start.turn).slerp(this.#own.turn, share);
    if (swung) joint.quaternion.premultiply(swung);
    joint.position.lerpVectors(start.at, this.#own.at, share);
    this.#shown.read(joint);
  }
}

export class Handover {
  readonly body: BearerBody;
  readonly #joints: readonly BlendedJoint[];
  readonly #isNear: boolean;
  readonly #over: 1 | -1 | 0;
  #seconds = 0;

  constructor(body: BearerBody, yaw: number, isGettingOn: boolean, hasSaddle: boolean) {
    const { bodyPivot, spine, neck } = body.gait;
    const joints = [bodyPivot, spine, neck, ...body.legs.flatMap(({ hip, knee, ankle }) => [hip, knee, ankle]), ...body.arms.flatMap(({ shoulder, elbow }) => [shoulder, elbow])];
    this.body = body;
    this.#joints = joints.map((joint) => new BlendedJoint(joint));
    const figure = bodyPivot.parent!;
    figure.updateWorldMatrix(true, false);
    const start = figure.worldToLocal(this.#joints[0]!.start.at.setFromMatrixPosition(bodyPivot.matrixWorld));
    this.#isNear = start.length() < FURTHEST;
    const aside = start.x * Math.cos(yaw) - start.z * Math.sin(yaw);
    this.#over = !hasSaddle ? 0 : aside < 0 === isGettingOn ? 1 : -1;
  }

  step(dt: number): boolean {
    if (!this.#isNear) return false;
    this.#seconds += dt;
    const share = Math.min(1, this.#seconds / SECONDS);
    const midway = Math.sin(Math.PI * share);
    swing.setFromEuler(OVER_THE_SADDLE.set(BACK * midway, 0, this.#over * ASIDE * midway));
    const swinging = this.body.legs[this.#over === 1 ? 1 : 0].hip;
    for (const blended of this.#joints) blended.show(share * share * (3 - 2 * share), this.#over !== 0 && blended.joint === swinging ? swing : null);
    return share < 1;
  }
}
