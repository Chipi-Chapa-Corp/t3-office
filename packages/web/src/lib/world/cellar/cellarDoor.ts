import { type DoorActorProximity, pushedBy, type SwingDoor, swingDoor } from "../../doorSwing.ts";
import type { KitBatch } from "../kitBatch.ts";
import type { Placement, Stance } from "../plan.ts";
import { type Cellar, hatchOf, hingeOf } from "./cellarPlan.ts";

const OPEN_ANGLE = 1.4;

export class CellarDoor {
  readonly placements: readonly [Placement];
  readonly #hatch: Stance;
  readonly #swing: SwingDoor = { maxOpenRad: OPEN_ANGLE, currentAngle: 0, holdOpenSec: 0, lastSwingDir: 1 };
  #batch: KitBatch | null = null;
  #index = 0;

  constructor(cellar: Cellar) {
    this.#hatch = hatchOf(cellar);
    this.placements = [{ asset: "cellar_door", ...hingeOf(cellar), y: cellar.y, scale: 1, isShadowless: true }];
  }

  get openness(): number {
    return Math.abs(this.#swing.currentAngle) / OPEN_ANGLE;
  }

  attach(batch: KitBatch, index: number): void {
    [this.#batch, this.#index] = [batch, index];
  }

  step(actors: readonly DoorActorProximity[], dt: number): boolean {
    const wasShut = this.#swing.currentAngle === 0;
    if (!swingDoor(this.#swing, pushedBy(this.#hatch, actors), dt)) return false;
    const [leaf] = this.placements;
    this.#batch?.move(this.#index, { ...leaf, rotY: leaf.rotY - this.#swing.currentAngle });
    return wasShut;
  }
}
