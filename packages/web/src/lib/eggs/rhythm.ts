const WINDOW = 0.17;
const LEAD_IN = 2;
const LANE_SECONDS = 2.2;

export type Hit = "good" | "early" | "over";

export class Rhythm {
  readonly #beats: readonly number[];
  #next = 0;
  good = 0;
  missed = 0;

  constructor(beats: readonly number[], startsAt: number) {
    this.#beats = beats.map((beat) => startsAt + LEAD_IN + beat);
  }

  get isOver(): boolean {
    return this.#next >= this.#beats.length;
  }

  hit(clock: number): Hit {
    const beat = this.#beats[this.#next];
    if (beat === undefined) return "over";
    if (Math.abs(clock - beat) > WINDOW) {
      this.missed += 1;
      return "early";
    }
    this.good += 1;
    this.#next += 1;
    return "good";
  }

  letPass(clock: number): boolean {
    const beat = this.#beats[this.#next];
    if (beat === undefined || clock < beat + WINDOW) return false;
    this.missed += 1;
    this.#next += 1;
    return true;
  }

  laneAt(clock: number): readonly number[] {
    return this.#beats.slice(this.#next).map((beat) => (beat - clock) / LANE_SECONDS).filter((away) => away < 1);
  }
}
