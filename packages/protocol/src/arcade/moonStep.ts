import type { Game } from "./game.ts";

export const LANES = { left: 1, down: 2, up: 4, right: 8 } as const;
export const STEP_EVENTS = { perfect: 1, good: 2, missed: 4 } as const;
export const TICKS_PER_BEAT = 30;
export const BEATS_PER_BAR = 4;
export const COUNT_IN_BARS = 1;

const TICKS_PER_BAR = TICKS_PER_BEAT * BEATS_PER_BAR;
const PERFECT_WITHIN = 4;
const GOOD_WITHIN = 8;
const REWARD = { perfect: 100, good: 50 } as const;
const COMBO_STEP = 12;
const BEST_MULTIPLIER = 4;
const FAREWELL_BARS = 1;
const STEPS: Readonly<Record<string, number>> = {
  "-": 0,
  L: LANES.left,
  D: LANES.down,
  U: LANES.up,
  R: LANES.right,
  H: LANES.left | LANES.right,
  V: LANES.down | LANES.up,
};
const DANCE = [
  "L---R---", "L---R---", "D---U---", "L-R-H---",
  "L-R-L-R-", "D-U-D-U-", "L-D-U-R-", "R-U-D-H-",
  "L-L-R-R-", "D-LRU---", "R-R-L-L-", "U-RLD---",
  "H---V---", "H---V---", "L-D-R-U-", "LDURH---",
  "LR-LR-U-", "DU-DU-R-", "RL-RL-D-", "UD-UD-H-",
  "LDUR--V-", "RUDL--V-", "LRLRDUDU", "H-V-H---",
] as const;

export type Verdict = "perfect" | "good" | "missed";

export interface Arrow {
  readonly tick: number;
  readonly lane: number;
}

export const ARROWS: readonly Arrow[] = DANCE.flatMap((bar, i) =>
  [...bar].flatMap((step, slot) => {
    const tick = ((COUNT_IN_BARS + i) * TICKS_PER_BAR) + slot * (TICKS_PER_BAR / bar.length);
    return Object.values(LANES).flatMap((lane) => (STEPS[step]! & lane ? [{ tick, lane }] : []));
  }),
);
export const DANCE_BARS = COUNT_IN_BARS + DANCE.length + FAREWELL_BARS;
export const DANCE_TICKS = DANCE_BARS * TICKS_PER_BAR;

export class MoonStep implements Game {
  readonly verdicts: (Verdict | null)[] = ARROWS.map(() => null);
  tick = 0;
  score = 0;
  events = 0;
  combo = 0;
  longest = 0;
  last: { readonly lanes: number; readonly tick: number; readonly verdict: Verdict | null } = { lanes: 0, tick: -TICKS_PER_BAR, verdict: null };
  #held = 0;
  #first = 0;

  get isOver(): boolean {
    return this.tick >= DANCE_TICKS;
  }

  get multiplier(): number {
    return Math.min(BEST_MULTIPLIER, 1 + Math.floor(this.combo / COMBO_STEP));
  }

  get share(): number {
    const worth = this.verdicts.reduce((sum, verdict) => sum + (verdict === "perfect" ? 1 : verdict === "good" ? 0.6 : 0), 0);
    return worth / ARROWS.length;
  }

  step(buttons: number): void {
    if (this.isOver) return;
    this.tick += 1;
    this.events = 0;
    const pressed = buttons & ~this.#held;
    this.#held = buttons;
    if (pressed) this.#tread(pressed);
    for (let i = this.#first; i < ARROWS.length && ARROWS[i]!.tick < this.tick - GOOD_WITHIN; i += 1) {
      this.#first = i + 1;
      if (this.verdicts[i] === null) this.#judge(i, "missed");
    }
  }

  #tread(pressed: number): void {
    let best: Verdict | null = null;
    for (let i = this.#first; i < ARROWS.length; i += 1) {
      const { tick, lane } = ARROWS[i]!;
      const away = Math.abs(tick - this.tick);
      if (tick > this.tick + GOOD_WITHIN) break;
      if (!(pressed & lane) || this.verdicts[i] !== null || away > GOOD_WITHIN) continue;
      pressed &= ~lane;
      best = away <= PERFECT_WITHIN ? "perfect" : "good";
      this.#judge(i, best);
    }
    this.last = { lanes: this.#held, tick: this.tick, verdict: best };
  }

  #judge(arrow: number, verdict: Verdict): void {
    this.verdicts[arrow] = verdict;
    this.events |= STEP_EVENTS[verdict];
    if (verdict === "missed") {
      this.combo = 0;
      return;
    }
    this.combo += 1;
    this.longest = Math.max(this.longest, this.combo);
    this.score += REWARD[verdict] * this.multiplier;
  }
}
