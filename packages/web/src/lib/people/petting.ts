import * as THREE from "three";
import type { BearerBody } from "../things/bearerBody.ts";
import { grasp } from "../things/holding.ts";
import { type Vec, along, mix } from "../world/sculptor.ts";
import type { Side } from "./anatomy.ts";
import { smooth } from "./form.ts";
import { settleHips } from "./hips.ts";

export interface Fur {
  readonly place: THREE.Matrix4;
  readonly back: readonly [Vec, Vec, Vec];
}

const BENDS_IN = 0.45;
const STANDS_FOR = 0.95;
const DROP = 0.64;
const LEAN = { least: 0.75, most: 1.08 } as const;
const GAP = { raised: 0.62, floor: 0.5 } as const;
const STROKE = { along: 1.25, returns: 0.55, lifts: 0.07 } as const;
const FOLD = 0.12;

const [middle, shoulder, pointing, slope] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
const intoCat = new THREE.Matrix4();

const lowOf = ({ place, back }: Fur) => THREE.MathUtils.clamp(1 - middle.set(...back[1]).applyMatrix4(place).y / STANDS_FOR, 0, 1);

export class Petting {
  #share = 0;
  #seconds = 0;

  get isActive(): boolean {
    return this.#share > 0;
  }

  step(isPetting: boolean, dt: number): void {
    this.#share = THREE.MathUtils.clamp(this.#share + (isPetting ? dt : -dt) / BENDS_IN, 0, 1);
    this.#seconds = this.#share === 0 ? 0 : this.#seconds + dt;
  }

  stepUp(position: THREE.Vector3, fur: Fur): void {
    const gap = mix(GAP.raised, GAP.floor, lowOf(fur));
    const [x, z] = [middle.x - position.x, middle.z - position.z];
    const step = Math.max(0, 1 - gap / Math.hypot(x, z)) * smooth(0, 1, this.#share);
    position.x += x * step;
    position.z += z * step;
  }

  pose(body: BearerBody, [side]: readonly Side[], fur: Fur): void {
    if (!this.isActive || !side) return;
    const share = smooth(0, 1, this.#share);
    const low = lowOf(fur);
    settleHips(body, { drop: DROP * low * share, twist: 0, lean: mix(LEAN.least, LEAN.most, low) * share, tucked: 0 });
    const arm = body.arms[side < 0 ? 0 : 1];
    arm.shoulder.updateWorldMatrix(true, false);
    const { x, y, z } = pointing.subVectors(middle, shoulder.setFromMatrixPosition(arm.shoulder.matrixWorld)).setY(0).normalize().transformDirection(intoCat.copy(fur.place).invert());
    grasp(body, side, fur.place, { ...this.#strokeOn(fur.back), fingers: [x, y, z], fold: FOLD }, share);
  }

  #strokeOn(back: Fur["back"]): { readonly at: Vec; readonly palm: Vec } {
    const beat = this.#seconds % (STROKE.along + STROKE.returns);
    const isStroking = beat < STROKE.along;
    const way = isStroking ? smooth(0, STROKE.along, beat) : smooth(STROKE.along + STROKE.returns, STROKE.along, beat);
    const [from, to, share] = way < 0.5 ? [back[0], back[1], way * 2] : [back[1], back[2], way * 2 - 1];
    const lift = isStroking ? 0 : Math.sin(((beat - STROKE.along) / STROKE.returns) * Math.PI) * STROKE.lifts;
    slope.set(back[2][0] - back[0][0], back[2][1] - back[0][1], back[2][2] - back[0][2]).normalize();
    const { x, y, z } = pointing.set(0, -1, 0).addScaledVector(slope, slope.y).normalize();
    return { at: along([mix(from[0], to[0], share), mix(from[1], to[1], share), mix(from[2], to[2], share)], [0, 1, 0], lift), palm: [x, y, z] };
  }
}
