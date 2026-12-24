import type { Signalled } from "./rider.ts";

const SECONDS_PER_COUNT = 0.05;

export interface TrickPose {
  readonly roll: number;
  readonly spin: number;
  readonly hop: number;
  readonly feet: number;
  readonly tuck: number;
  readonly arms: number;
  readonly inHand: number;
}

const FLAT: TrickPose = { roll: 0, spin: 0, hop: 0, feet: 0, tuck: 0, arms: 0, inHand: 0 };
const FULL = Math.PI * 2;

const ease = (p: number) => p * p * (3 - 2 * p);
const arc = (p: number) => Math.sin(p * Math.PI);
const between = (p: number, from: number, to: number) => ease(Math.min(1, Math.max(0, (p - from) / (to - from))));

const feetUp = (p: number) => 0.13 * between(p, 0, 0.24) * (1 - between(p, 0.74, 1));

export const TRICKS: readonly ((p: number) => TrickPose)[] = [
  (p) => ({ ...FLAT, roll: FULL * between(p, 0.08, 0.86), hop: 0.12 * arc(p), feet: feetUp(p), tuck: 0.6 * arc(p), arms: arc(p) }),
  (p) => ({ ...FLAT, roll: -FULL * between(p, 0.1, 0.84), spin: FULL * ease(p), hop: 0.16 * arc(p), feet: feetUp(p), tuck: 0.75 * arc(p), arms: 0.6 * arc(p) }),
  (p) => ({ ...FLAT, arms: arc(p) ** 0.5, inHand: between(p, 0.06, 0.34) * (1 - between(p, 0.66, 0.96)) }),
  (p) => ({ ...FLAT, spin: FULL * 2 * ease(p), tuck: arc(p) ** 0.5 }),
];

export function signTrick(trick: number, seconds: number): number {
  return 1 + trick + TRICKS.length * Math.floor(seconds / SECONDS_PER_COUNT);
}

export function trickAt(last: Signalled | null): TrickPose {
  if (!last || last.signal === 0) return FLAT;
  const seconds = Math.floor((last.signal - 1) / TRICKS.length) * SECONDS_PER_COUNT;
  return last.seconds < seconds ? TRICKS[(last.signal - 1) % TRICKS.length]!(last.seconds / seconds) : FLAT;
}
