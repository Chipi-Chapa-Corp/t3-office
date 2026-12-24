import { type Game, TICKS_PER_SECOND } from "./game.ts";

export const BOOTH_EVENTS = { beep: 1, flash: 2, printed: 4 } as const;
export const FRAMES = 4;

const COUNT = 3;
const BEAT = Math.round(0.7 * TICKS_PER_SECOND);
const PER_FRAME = BEAT * (COUNT + 1);
const PRINTS_FOR = 3 * TICKS_PER_SECOND;

export class Booth implements Game {
  readonly score = 0;
  tick = 0;
  events = 0;

  get frame(): number {
    return Math.min(FRAMES, Math.floor(this.tick / PER_FRAME));
  }

  get count(): number {
    return this.frame === FRAMES ? 0 : COUNT - Math.floor((this.tick % PER_FRAME) / BEAT);
  }

  get isOver(): boolean {
    return this.tick >= FRAMES * PER_FRAME + PRINTS_FOR;
  }

  step(): void {
    if (this.isOver) return;
    this.tick += 1;
    this.events = this.tick === FRAMES * PER_FRAME + PRINTS_FOR ? BOOTH_EVENTS.printed : 0;
    if (this.tick > FRAMES * PER_FRAME || this.tick % BEAT !== 0) return;
    this.events |= this.tick % PER_FRAME === 0 ? BOOTH_EVENTS.flash : BOOTH_EVENTS.beep;
  }
}
