import * as THREE from "three";
import { turnAbout } from "../bodySway3d.ts";
import { bendLeg } from "../gait3d.ts";
import { type BearerBody, reachWithArm } from "./bearerBody.ts";
import { SOLE } from "./kinds/rollerblades.ts";
import { DEEPEST_CROUCH, Roller } from "./roller3d.ts";
import { BLADE_TRICKS } from "./skateTricks.ts";
import type { ThingMotion } from "./thing.ts";

const PUSH_SECONDS = 1.15;
const CROUCH = { standing: 0.06, fast: 0.14, fastAt: 15, tuck: 0.24 } as const;
const STRIDE = { apart: 0.1, wide: 0.24, back: 0.3, ahead: 0.08, lift: 0.1, toes: 0.55, sway: 0.09 } as const;
const COASTING = { apart: 0.09, stagger: 0.09 } as const;
const EAGLE = 0.32;
const ANKLE_BEHIND = 0.034;
const HUNCH = { standing: 0.08, crouched: 1.7 } as const;
const HAND = { low: -0.44, wide: 0.2, swing: 0.34, raised: 0.46, out: 0.34 } as const;
const SIDES = [-1, 1] as const;
const UP = new THREE.Vector3(0, 1, 0);

const target = new THREE.Vector3();
const offset = new THREE.Vector3();
const turn = new THREE.Euler(0, 0, 0, "YXZ");
const frame = new THREE.Quaternion();
const sole = new THREE.Quaternion();
const size = new THREE.Vector3();
const mix = THREE.MathUtils.lerp;

export class Blader extends Roller {
  readonly #feet = [new THREE.Matrix4(), new THREE.Matrix4()] as const;

  constructor(body: BearerBody, yaw: number) {
    super(body, yaw, BLADE_TRICKS, PUSH_SECONDS);
  }

  override get motion(): ThingMotion {
    return { ...super.motion, feet: this.#feet };
  }

  pose(): void {
    const { gait, legs, arms, scale } = this.body;
    const { root, bodyPivot, spine, neck, head } = gait;
    const { spin, tuck, apart, arms: spread } = this.trick;
    const crouch = Math.min(DEEPEST_CROUCH, CROUCH.standing + CROUCH.fast * Math.min(1, this.speed / CROUCH.fastAt) + this.squash + CROUCH.tuck * tuck);
    const hipHeight = legs[0].hip.position.y;
    const beat = this.pushed * Math.PI * 2;

    frame.setFromEuler(turn.set(this.pitch, this.yaw + spin, -this.lean));
    bodyPivot.quaternion.copy(frame);
    offset.set(Math.sin(beat) * STRIDE.sway * this.pushing, SOLE * scale - crouch, 0);
    bodyPivot.position.copy(offset).applyQuaternion(frame).divideScalar(scale);

    SIDES.forEach((side, i) => {
      const leg = legs[i]!;
      const phase = beat - (side * Math.PI) / 2;
      const out = Math.max(0, Math.sin(phase));
      const isReturning = Math.sin(phase) > 0 && Math.cos(phase) < 0;
      const footTurn = side * mix(0.06, STRIDE.toes * out, this.pushing) + side * apart * 0.5;
      target.set(
        side * (mix(COASTING.apart, STRIDE.apart + STRIDE.wide * out, this.pushing) + EAGLE * apart),
        SOLE * scale + (isReturning ? STRIDE.lift * out * this.pushing : 0) + tuck * 0.05,
        mix(-side * COASTING.stagger, STRIDE.ahead - STRIDE.back * out, this.pushing) * (1 - apart),
      );
      sole.setFromAxisAngle(UP, footTurn);
      this.#feet[i]!.compose(target, sole, size.setScalar(scale)).multiply(new THREE.Matrix4().makeTranslation(0, -SOLE, ANKLE_BEHIND));
      target.y += leg.soleHeight * scale;
      bendLeg(leg, target.sub(offset).divideScalar(scale).sub(leg.hip.position));
      leg.ankle.quaternion.copy(leg.hip.quaternion).multiply(leg.knee.quaternion).invert().multiply(sole);
    });

    const hunch = HUNCH.standing + crouch * HUNCH.crouched;
    turnAbout(spine, hipHeight, hunch, 0, 0);
    turnAbout(neck, head.position.y, -hunch * 0.75, 0, this.lean * 0.6);
    const raise = Math.max(spread, Number(this.isAloft) * 0.35);
    SIDES.forEach((side, i) => {
      const swing = Math.sin(beat + (side * Math.PI) / 2) * HAND.swing * this.pushing;
      reachWithArm(arms[i]!, target.set(side * mix(HAND.wide, HAND.raised, raise), mix(HAND.low, 0.04, raise), mix(0.1 + swing, 0.02, raise)).divideScalar(scale), side * HAND.out);
    });
    this.matrix.makeRotationFromQuaternion(frame).setPosition(root.position);
  }
}
