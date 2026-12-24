import { type Collider, createCollider, WORLD_SCALE } from "@t3-office/protocol";
import { type Footing, toLocalSpot, toWorldSpot } from "../world/plan.ts";
import type { Motor } from "./motor.ts";

export const GATE = { long: 2.45, up: 0.96, thick: 0.05, post: 0.17, steepest: 1.42 } as const;
const OPENS_WITHIN = 7.5;
const HOLDS_WITHIN = 3.4;
const LIFTS_IN = 1.1;
const FREE_FROM = 0.45;
const NOTCHES = 14;

export class Gate {
  readonly at: Footing;
  lift = 0;

  constructor(at: Footing) {
    this.at = at;
  }

  get notch(): number {
    return Math.floor(this.lift * NOTCHES);
  }

  get colliders(): readonly Collider[] {
    const post = this.#block(0, GATE.post, GATE.post, 1.1);
    return this.lift < FREE_FROM ? [post, this.#block(GATE.long / 2, GATE.long / 2, GATE.thick, GATE.up + GATE.thick)] : [post];
  }

  step(motors: readonly Motor[], dt: number): void {
    const isWanted = motors.some(({ isRunning, isStanding, pose: { x, z } }) => {
      const away = this.#awayFrom(x, z);
      return away < HOLDS_WITHIN || (away < OPENS_WITHIN && (isRunning || !isStanding));
    });
    this.lift = Math.max(0, Math.min(1, this.lift + (isWanted ? dt : -dt) / LIFTS_IN));
  }

  #awayFrom(x: number, z: number): number {
    const { across, out } = toLocalSpot(this.at, x, z);
    return Math.hypot(across - GATE.long / 2, out);
  }

  #block(across: number, halfWidth: number, halfDepth: number, top: number): Collider {
    const { x, z } = toWorldSpot(this.at, across, 0);
    return createCollider(x / WORLD_SCALE, z / WORLD_SCALE, halfWidth / WORLD_SCALE, halfDepth / WORLD_SCALE, top, this.at.rotY);
  }
}
