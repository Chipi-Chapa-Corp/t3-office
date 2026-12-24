import * as THREE from "three";
import { turnAbout } from "../bodySway3d.ts";
import { bendLeg } from "../gait3d.ts";
import { type BearerBody, reachWithArm } from "./bearerBody.ts";
import { barAt, SCOOTER_DECK } from "./kinds/scooter.ts";
import { DEEPEST_CROUCH, Roller } from "./roller3d.ts";
import { SCOOTER_TRICKS } from "./skateTricks.ts";
import type { ThingMotion } from "./thing.ts";

const PUSH_SECONDS = 0.78;
const SCOOTER_LEANS = 0.6;
const STEERS = 0.5;
const HIPS = -0.13;
const CROUCH = { standing: 0.05, fast: 0.05, fastAt: 15, tuck: 0.2 } as const;
const FEET = [{ side: -0.045, forward: -0.17 }, { side: 0.04, forward: -0.02 }] as const;
const KICK = { aside: -0.2, from: 0.2, to: -0.55, lands: 0.22, leaves: 0.62, lift: 0.09 } as const;
const TOES = 0.16;
const HUNCH = { standing: 0.1, crouched: 0.9 } as const;
const GRIP = 0.19;
const LET_GO = { wide: 0.5, height: 0.12, ahead: 0.05 } as const;
const ELBOWS_OUT = 0.5;
const SIDES = [-1, 1] as const;
const UP = new THREE.Vector3(0, 1, 0);
const FORWARD = new THREE.Vector3(0, 0, 1);

const target = new THREE.Vector3();
const offset = new THREE.Vector3();
const down = new THREE.Vector3();
const turn = new THREE.Euler(0, 0, 0, "YXZ");
const frame = new THREE.Quaternion();
const stance = new THREE.Quaternion();
const sole = new THREE.Quaternion();
const mix = THREE.MathUtils.lerp;

export class Scooterist extends Roller {
  constructor(body: BearerBody, yaw: number) {
    super(body, yaw, SCOOTER_TRICKS, PUSH_SECONDS);
  }

  override get motion(): ThingMotion {
    return { ...super.motion, steer: this.#steer };
  }

  get #steer(): number {
    return this.lean * STEERS + this.trick.bar;
  }

  pose(): void {
    const { gait, legs, arms, scale } = this.body;
    const { root, bodyPivot, spine, neck, head } = gait;
    const { spin, tuck, arms: released } = this.trick;
    const crouch = Math.min(DEEPEST_CROUCH, CROUCH.standing + CROUCH.fast * Math.min(1, this.speed / CROUCH.fastAt) + this.squash + CROUCH.tuck * tuck);
    const hipHeight = legs[0].hip.position.y;

    frame.setFromEuler(turn.set(this.pitch, this.yaw + spin, -this.lean * SCOOTER_LEANS));
    stance.setFromAxisAngle(FORWARD, -this.lean * (1 - SCOOTER_LEANS));
    bodyPivot.quaternion.copy(frame).multiply(stance);
    offset.set(0, SCOOTER_DECK - crouch, HIPS);
    bodyPivot.position.copy(offset).applyQuaternion(frame).divideScalar(scale);
    stance.invert();

    SIDES.forEach((side, i) => {
      const leg = legs[i]!;
      target.set(FEET[i]!.side, SCOOTER_DECK, FEET[i]!.forward);
      if (i === 0) this.#kick(target);
      target.y += leg.soleHeight * scale;
      bendLeg(leg, target.sub(offset).applyQuaternion(stance).divideScalar(scale).sub(leg.hip.position));
      sole.setFromAxisAngle(UP, side * TOES).premultiply(stance);
      leg.ankle.quaternion.copy(leg.hip.quaternion).multiply(leg.knee.quaternion).invert().multiply(sole);
    });

    const hunch = HUNCH.standing + crouch * HUNCH.crouched;
    turnAbout(spine, hipHeight, hunch, 0, 0);
    turnAbout(neck, head.position.y, -hunch * 0.8, 0, this.lean * 0.5);
    this.matrix.makeRotationFromQuaternion(frame).setPosition(root.position);
    SIDES.forEach((side, i) => {
      const arm = arms[i]!;
      const shoulders = arm.shoulder.parent!;
      shoulders.updateWorldMatrix(true, false);
      shoulders.worldToLocal(barAt(side * GRIP, this.lean * STEERS, target).applyMatrix4(this.matrix)).sub(arm.shoulder.position);
      target.lerp(offset.set(side * LET_GO.wide, LET_GO.height, LET_GO.ahead).divideScalar(scale), released);
      reachWithArm(arm, target, side * ELBOWS_OUT);
    });
  }

  #kick(foot: THREE.Vector3): void {
    const { aside, from, to, lands, leaves, lift } = KICK;
    const p = this.pushed;
    const back = Math.max(0, (p - leaves) / (1 - leaves));
    const isDown = p > lands && p < leaves;
    const forward = isDown ? mix(from, to, (p - lands) / (leaves - lands)) : back > 0 ? mix(to, from, back) : from;
    const height = isDown ? 0 : back > 0 ? lift * (1 + Math.sin(back * Math.PI)) * back : lift * (1 - p / lands);
    foot.lerp(down.set(aside, height, forward), this.pushing);
  }
}
