import * as THREE from "three";
import type { Side } from "../../people/anatomy.ts";
import { poseArm } from "../../people/armPose.ts";
import type { BearerBody } from "../../things/bearerBody.ts";
import type { Vec } from "../../world/sculptor.ts";

const QUICK = 9;
const target = new THREE.Vector3();

export function reachFor(inWorld: THREE.Matrix4, bearer: BearerBody, side: Side, spot: Vec, share: number, fold: number): void {
  const { head } = bearer.gait;
  head.updateWorldMatrix(true, false);
  const { x, y, z } = head.worldToLocal(target.set(...spot).applyMatrix4(inWorld));
  poseArm(bearer, side, { on: "head", at: [x, y, z], elbowOut: 0.35, palm: null, fold, thumb: 0 }, share, null);
}

export class Easing {
  readonly #shares = new Map<string, number>();

  towards(who: string, wanted: number, dt: number): number {
    const before = this.#shares.get(who) ?? 0;
    const share = before + (wanted - before) * (1 - Math.exp(-dt * QUICK));
    this.#shares.set(who, share);
    return share;
  }
}
