import * as THREE from "three";
import { SLEEVE } from "./sizes.ts";

const LEAN = { back: -0.2, forward: 0.36 } as const;
const SPACING = 0.05;
const OPENS = 0.05;
const RISES = SLEEVE.side * 0.42;
const FLIPS_PER_SECOND = 7;
const SETTLED = 0.0005;

export class Crate {
  readonly #count: number;
  #wanted = 0;
  #front = 0;
  #offered = 0;
  #isAttended = false;

  constructor(count: number) {
    this.#count = count;
  }

  get inView(): number {
    return this.#wanted;
  }

  turnTo(index: number): void {
    this.#wanted = index;
  }

  after(): number {
    return (this.#wanted + 1) % this.#count;
  }

  attend(isAttended: boolean): void {
    this.#isAttended = isAttended;
  }

  step(dt: number): boolean {
    const [turns, rises] = [this.#wanted - this.#front, Number(this.#isAttended) - this.#offered];
    if (turns === 0 && rises === 0) return false;
    const ease = 1 - Math.exp(-FLIPS_PER_SECOND * dt);
    this.#front = Math.abs(turns) < SETTLED ? this.#wanted : this.#front + turns * ease;
    this.#offered = Math.abs(rises) < SETTLED ? Number(this.#isAttended) : this.#offered + rises * ease;
    return true;
  }

  poseOf(index: number, target: THREE.Matrix4): THREE.Matrix4 {
    const passed = THREE.MathUtils.smoothstep(this.#front - index, 0, 1);
    const shown = Math.max(0, 1 - Math.abs(this.#front - index)) * this.#offered;
    const behind = (index - (this.#count - 1) / 2) * -SPACING;
    return target.makeRotationX(LEAN.back + (LEAN.forward - LEAN.back) * passed).setPosition(0, shown * RISES, behind + (passed - 0.5) * OPENS);
  }
}
