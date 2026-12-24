import type { Signalled } from "./rider.ts";

const SECONDS_PER_COUNT = 0.05;
const MOST_TRICKS = 4;

export interface TrickPose {
  readonly roll: number;
  readonly spin: number;
  readonly hop: number;
  readonly feet: number;
  readonly tuck: number;
  readonly arms: number;
  readonly inHand: number;
  readonly bar: number;
  readonly apart: number;
}

export type Trick = (p: number) => TrickPose;

const FLAT: TrickPose = { roll: 0, spin: 0, hop: 0, feet: 0, tuck: 0, arms: 0, inHand: 0, bar: 0, apart: 0 };
const FULL = Math.PI * 2;

const ease = (p: number) => p * p * (3 - 2 * p);
const arc = (p: number) => Math.sin(p * Math.PI);
const between = (p: number, from: number, to: number) => ease(Math.min(1, Math.max(0, (p - from) / (to - from))));

const feetUp = (p: number) => 0.13 * between(p, 0, 0.24) * (1 - between(p, 0.74, 1));

export const BOARD_TRICKS: readonly Trick[] = [
  (p) => ({ ...FLAT, roll: FULL * between(p, 0.08, 0.86), hop: 0.12 * arc(p), feet: feetUp(p), tuck: 0.6 * arc(p), arms: arc(p) }),
  (p) => ({ ...FLAT, roll: -FULL * between(p, 0.1, 0.84), spin: FULL * ease(p), hop: 0.16 * arc(p), feet: feetUp(p), tuck: 0.75 * arc(p), arms: 0.6 * arc(p) }),
  (p) => ({ ...FLAT, arms: arc(p) ** 0.5, inHand: between(p, 0.06, 0.34) * (1 - between(p, 0.66, 0.96)) }),
  (p) => ({ ...FLAT, spin: FULL * 2 * ease(p), tuck: arc(p) ** 0.5 }),
];

export const SCOOTER_TRICKS: readonly Trick[] = [
  (p) => ({ ...FLAT, bar: FULL * between(p, 0.18, 0.82), arms: between(p, 0.02, 0.18) * (1 - between(p, 0.82, 0.98)), tuck: 0.4 * arc(p) }),
  (p) => ({ ...FLAT, spin: FULL * ease(p), tuck: 0.7 * arc(p) }),
  (p) => ({ ...FLAT, spin: -FULL * ease(p), bar: -FULL * between(p, 0.18, 0.82), arms: between(p, 0.02, 0.18) * (1 - between(p, 0.82, 0.98)), tuck: 0.5 * arc(p) }),
];

export const BLADE_TRICKS: readonly Trick[] = [
  (p) => ({ ...FLAT, spin: FULL * ease(p), tuck: 0.5 * arc(p), arms: 0.3 * arc(p) }),
  (p) => ({ ...FLAT, apart: arc(p) ** 0.6, arms: arc(p) ** 0.5 }),
  (p) => ({ ...FLAT, spin: -FULL * 2 * ease(p), tuck: arc(p) ** 0.5 }),
];

const whirl = (way: -1 | 1): Trick => (p) => ({ ...FLAT, spin: way * FULL * 2 * (1 - (1 - p) ** 2), arms: between(p, 0, 0.15) * (1 - between(p, 0.7, 1)) });

export const CHAIR_TRICKS: readonly Trick[] = [whirl(1), whirl(-1)];

export function signTrick(trick: number, seconds: number): number {
  return 1 + trick + MOST_TRICKS * Math.floor(seconds / SECONDS_PER_COUNT);
}

export function trickAt(last: Signalled | null, tricks: readonly Trick[]): TrickPose {
  if (!last || last.signal === 0) return FLAT;
  const seconds = Math.floor((last.signal - 1) / MOST_TRICKS) * SECONDS_PER_COUNT;
  return last.seconds < seconds ? tricks[(last.signal - 1) % MOST_TRICKS]!(last.seconds / seconds) : FLAT;
}
