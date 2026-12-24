import type { BearerBody } from "./bearerBody.ts";

const SECONDS = 0.42;
const REACHES_AT = 0.14;
const TOUCH = 0.35;
const STRIKE = 1.15;
const STRAIGHTENS = 0.8;

export class LegSwing {
  readonly #strength: number;
  #seconds = 0;

  constructor(strength: number) {
    this.#strength = strength;
  }

  step(dt: number): boolean {
    this.#seconds += dt;
    return this.#seconds < SECONDS;
  }

  pose({ legs: [right] }: BearerBody): void {
    const share = this.#seconds / SECONDS;
    const raised = share < REACHES_AT ? share / REACHES_AT : Math.cos(((share - REACHES_AT) / (1 - REACHES_AT)) * (Math.PI / 2)) ** 2;
    right.hip.rotation.x -= raised * (TOUCH + (STRIKE - TOUCH) * this.#strength);
    right.knee.rotation.x *= 1 - raised * STRAIGHTENS;
  }
}
