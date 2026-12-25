import type { Memory, Outside, Purse, Spot } from "./egg.ts";
import { SOUL_GAINED } from "./sounds.ts";

const NOTE = "souls";
const SOUL_COLORS = [0x3ef2e6, 0xf4c430, 0xffffff] as const;

export class SoulPurse implements Purse {
  readonly #memory: Memory;
  readonly #outside: () => Outside;
  #souls: number;
  luck = 1;

  constructor(memory: Memory, outside: () => Outside) {
    this.#memory = memory;
    this.#outside = outside;
    this.#souls = Number(memory.read(NOTE));
  }

  get souls(): number {
    return this.#souls;
  }

  earn(souls: number, at: Spot): void {
    this.refund(Math.round(souls * this.luck), at);
  }

  refund(souls: number, at: Spot): void {
    this.#hold(this.#souls + souls);
    this.#outside().play(SOUL_GAINED, at);
    this.#outside().burst({ x: at.x, y: at.y + 1.2, z: at.z }, 18, SOUL_COLORS);
  }

  spend(souls: number): boolean {
    if (souls > this.#souls) return false;
    this.#hold(this.#souls - souls);
    return true;
  }

  #hold(souls: number): void {
    this.#souls = souls;
    this.#memory.write(NOTE, String(souls));
  }
}
