export const TICKS_PER_SECOND = 60;

export interface Game {
  readonly tick: number;
  readonly score: number;
  readonly isOver: boolean;
  readonly events: number;
  step(buttons: number): void;
}
