import { type DoorActorProximity, pushedBy, type SwingDoor, swingDoor } from "../../../doorSwing.ts";
import type { Stance } from "../../plan.ts";

const OPEN_ANGLE = 1.45;

export interface HungDoor {
  readonly doorway: Stance;
  readonly w: number;
  readonly color: number;
  readonly opens: "in" | "out";
}

export class HouseDoor {
  readonly #swing: SwingDoor = { maxOpenRad: OPEN_ANGLE, currentAngle: 0, holdOpenSec: 0, lastSwingDir: 1 };

  constructor(readonly hung: HungDoor) {}

  get isShut(): boolean {
    return this.#swing.currentAngle === 0;
  }

  get turn(): number {
    const { doorway, opens } = this.hung;
    return doorway.rotY + Math.abs(this.#swing.currentAngle) * (opens === "in" ? 1 : -1);
  }

  step(actors: readonly DoorActorProximity[], dt: number): void {
    swingDoor(this.#swing, pushedBy(this.hung.doorway, actors), dt);
  }
}
