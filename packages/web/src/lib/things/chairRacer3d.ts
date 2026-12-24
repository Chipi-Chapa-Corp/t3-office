import * as THREE from "three";
import { turnAbout } from "../bodySway3d.ts";
import { bendLeg, turnBetween } from "../gait3d.ts";
import { HIP } from "../sitting3d.ts";
import { type BearerBody, reachWithArm } from "./bearerBody.ts";
import { KICK, KICKED_SPEED } from "./castors.ts";
import { grasp } from "./holding.ts";
import { armRest, CHAIR_SEAT } from "./kinds/officeChair.ts";
import type { RideStep } from "./rider.ts";
import { Roller } from "./roller3d.ts";
import { CHAIR_TRICKS } from "./skateTricks.ts";
import type { ThingMotion } from "./thing.ts";

const HIPS = -0.02;
const APART = 0.12;
const RESTING = { ahead: 0.33, up: 0 } as const;
const GLIDING = { ahead: 0.52, up: 0.13 } as const;
const PLANTED = { from: 0.46, to: 0.08 } as const;
const RECOVERS = 0.32;
const RECOVERY_LIFT = 0.07;
const GLIDES_FROM = 0.5;
const GLIDES_AT = 2;
const THRILLED_FROM = KICKED_SPEED * 1.02;
const THRILLED_AT = KICKED_SPEED * 1.15;
const FOLLOWS = 20;
const TOES_UP = 0.45;
const BACK = { leans: -0.1, kicks: 0.3, thrilled: -0.12 } as const;
const BASE_FOLLOWS = 1.6;
const ARMS_UP = { wide: 0.42, height: 1.62, ahead: 0.12 } as const;
const ELBOWS_OUT = 0.35;
const SIDES = [-1, 1] as const;
const RIGHT = new THREE.Vector3(1, 0, 0);

const { smoothstep, lerp } = THREE.MathUtils;
const target = new THREE.Vector3();
const turn = new THREE.Euler(0, 0, 0, "YXZ");
const swivel = new THREE.Quaternion();
const undo = new THREE.Matrix4();

export class ChairRacer extends Roller {
  readonly #feet = { ahead: RESTING.ahead as number, up: RESTING.up as number };
  readonly #hips: number;
  #back = 0;
  #arms = 0;
  #base: number;

  constructor(body: BearerBody, yaw: number) {
    super(body, yaw, CHAIR_TRICKS, KICK.every);
    this.#base = yaw;
    this.#hips = HIPS + body.girth.behind * body.scale;
  }

  override get motion(): ThingMotion {
    return { ...super.motion, steer: this.#base - this.yaw - this.trick.spin };
  }

  override step(step: RideStep): void {
    super.step(step);
    const { signal, dt } = step;
    const kick = signal?.signal === 0 ? signal.seconds : Infinity;
    const glide = this.isAloft ? 1 : smoothstep(this.speed, GLIDES_FROM, GLIDES_AT);
    const isPlanted = kick < KICK.lasts;
    const recovered = smoothstep(kick - KICK.lasts, 0, RECOVERS);
    const ahead = isPlanted ? lerp(PLANTED.from, PLANTED.to, kick / KICK.lasts) : lerp(PLANTED.to, lerp(RESTING.ahead, GLIDING.ahead, glide), recovered);
    const up = isPlanted ? 0 : lerp(RESTING.up, GLIDING.up, glide) * recovered + RECOVERY_LIFT * Math.sin(recovered * Math.PI);
    const thrill = Math.max(this.trick.arms, smoothstep(this.speed, THRILLED_FROM, THRILLED_AT));
    const follow = 1 - Math.exp(-dt * FOLLOWS);
    this.#feet.ahead += (ahead - this.#feet.ahead) * follow;
    this.#feet.up += (up - this.#feet.up) * follow;
    const back = BACK.leans * glide + BACK.kicks * Math.sin(Math.PI * smoothstep(kick, 0, KICK.lasts * 2)) + BACK.thrilled * thrill;
    this.#back += (back - this.#back) * follow;
    this.#arms += (thrill - this.#arms) * (1 - Math.exp(-dt * FOLLOWS * 0.4));
    this.#base += turnBetween(this.#base, this.yaw) * (1 - Math.exp(-dt * BASE_FOLLOWS * this.speed));
  }

  pose(): void {
    const { gait, legs, arms, scale } = this.body;
    const { root, bodyPivot, spine, neck, head } = gait;
    const hipHeight = legs[0].hip.position.y;
    const hips = CHAIR_SEAT - this.squash * 0.3 + (hipHeight - HIP) * scale;
    turn.set(this.pitch, this.yaw + this.trick.spin, 0);
    bodyPivot.quaternion.setFromEuler(turn);
    bodyPivot.position.set(0, hips - hipHeight * scale, this.#hips).applyEuler(turn).divideScalar(scale);
    const fromChair = (side: number, height: number, forward: number) => target.set(side, height - hips + hipHeight * scale, forward - this.#hips).divideScalar(scale);

    const toes = -TOES_UP * smoothstep(this.#feet.up, 0, GLIDING.up);
    SIDES.forEach((side, i) => {
      const leg = legs[i]!;
      bendLeg(leg, fromChair(side * APART, this.#feet.up + leg.soleHeight * scale, this.#feet.ahead).sub(leg.hip.position));
      leg.ankle.quaternion.copy(leg.hip.quaternion).multiply(leg.knee.quaternion).invert().multiply(swivel.setFromAxisAngle(RIGHT, toes));
    });

    turnAbout(spine, hipHeight, this.#back, 0, this.lean * 0.6);
    turnAbout(neck, head.position.y, -this.#back * 0.8, 0, -this.lean * 0.4);
    this.matrix.makeRotationFromEuler(turn).setPosition(root.position);
    spine.updateMatrix();
    undo.copy(spine.matrix).invert();
    SIDES.forEach((side, i) => {
      const arm = arms[i]!;
      arm.wrist.quaternion.identity();
      reachWithArm(arm, fromChair(side * ARMS_UP.wide, ARMS_UP.height, ARMS_UP.ahead).applyMatrix4(undo).sub(arm.shoulder.position), side * ELBOWS_OUT);
      grasp(this.body, side, this.matrix, armRest(side), 1 - this.#arms);
    });
  }
}
