import type { Bench } from "@t3-office/protocol";

const WORTH_TELLING = 1 / 7;

export class Grime {
  level = 0;
  #heard: Bench | null = null;
  #told = 0;

  hear(note: Bench | null): void {
    if (note === this.#heard) return;
    this.#heard = note;
    this.level = this.#told = note ? Number(note.work) : 0;
  }

  gather(dirt: number): string | null {
    this.level = Math.min(1, this.level + dirt);
    const isWorthTelling = this.level - this.#told >= WORTH_TELLING || (this.level === 1 && this.#told < 1);
    if (!isWorthTelling) return null;
    this.#told = this.level;
    return this.level.toFixed(2);
  }

  rinse(): void {
    this.level = this.#told = 0;
  }
}
