import { across, SIDES } from "./plan.ts";
import { type Path, STOP } from "./sentence.ts";
import type { Page, Tongue } from "./tongue.ts";

interface Step {
  readonly word: string;
  readonly side: number;
}

export interface Spot {
  readonly path: Path;
  readonly back: number;
}

const LADDER_SIDE = 3;

export class Walk {
  readonly #tongue: Tongue;
  readonly #steps: Step[] = [];
  #pages: readonly Page[];
  #turn = 0;

  constructor(tongue: Tongue) {
    this.#tongue = tongue;
    this.#pages = tongue.pages([]);
  }

  get path(): Path {
    return this.#steps.map(({ word }) => word);
  }

  get back(): number {
    const last = this.#steps.at(-1);
    return last ? across(last.side) : LADDER_SIDE;
  }

  get book(): string | null {
    return this.#tongue.bookOpenedBy(this.path);
  }

  turnTo(turn: number): void {
    this.#turn = turn % this.#pages.length;
  }

  wordOver(side: number): string | null {
    const door = (side - this.back - 1 + SIDES) % SIDES;
    if (side === this.back) return this.#steps.at(-1)?.word ?? null;
    const word = this.#pages[this.#turn]![door]!;
    const isStart = this.#steps.length === 0 || this.#steps.at(-1)!.word === STOP;
    return isStart ? word[0]!.toUpperCase() + word.slice(1) : word;
  }

  beyond(side: number): Spot | null {
    if (side === this.back) {
      if (this.#steps.length === 0) return null;
      const before = this.#steps.at(-2);
      return { path: this.path.slice(0, -1), back: before ? across(before.side) : LADDER_SIDE };
    }
    return { path: [...this.path, this.wordOver(side)!], back: across(side) };
  }

  go(side: number): void {
    if (side === this.back) this.#steps.pop();
    else this.#steps.push({ word: this.wordOver(side)!, side });
    this.#pages = this.#tongue.pages(this.path);
    this.#turn = 0;
  }

  unsay(): void {
    this.go(this.back);
  }
}
