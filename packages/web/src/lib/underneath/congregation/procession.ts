import type { Vec } from "../../world/sculptor.ts";
import { BEATS_PER_PHRASE, STANDS_UNTIL, TURNS_FROM } from "./chant.ts";
import { HALL, LAMPS, SIDE_AISLE } from "./hall.ts";

const TOWARDS_THE_ORGAN = Math.PI;
const FILE = 1.9;
const EVERY = 4.9;
const SPACES_PER_PHRASE = 2;
const TURNS_IN = 0.7;
const [NEAR, , FAR] = LAMPS;
const PATH = [[FILE, NEAR.out], [FILE, FAR.out], [SIDE_AISLE, FAR.out], [SIDE_AISLE, NEAR.out]] as const;
const SIDES_OF_IT = PATH.map((from, i) => {
  const to = PATH[(i + 1) % PATH.length]!;
  return { from, to, length: Math.hypot(to[0] - from[0], to[1] - from[1]), turn: Math.atan2(to[0] - from[0], to[1] - from[1]) };
});
const LEGS = SIDES_OF_IT.map((leg, i) => ({ ...leg, begins: SIDES_OF_IT.slice(0, i).reduce((sum, { length }) => sum + length, 0) }));
const LENGTH = LEGS.reduce((sum, { length }) => sum + length, 0);
export const WALKERS_A_SIDE = Math.floor(LENGTH / EVERY);
const SPACING = LENGTH / WALKERS_A_SIDE;

export interface Walker {
  readonly at: Vec;
  readonly turn: number;
  readonly sway: number;
}

const smooth = (share: number): number => {
  const s = Math.min(1, Math.max(0, share));
  return s * s * (3 - 2 * s);
};

export function turnTowards(from: number, to: number, share: number): number {
  const across = Math.atan2(Math.sin(to - from), Math.cos(to - from));
  return from + across * share;
}

export function walkerAt(beat: number, index: number, side: -1 | 1): Walker {
  const phrase = Math.floor(beat / BEATS_PER_PHRASE);
  const at = beat - phrase * BEATS_PER_PHRASE;
  const steps = Math.min(TURNS_FROM, Math.max(STANDS_UNTIL, at)) - STANDS_UNTIL;
  const gone = (phrase + steps / (TURNS_FROM - STANDS_UNTIL)) * SPACES_PER_PHRASE * SPACING;
  const along = (((gone + index * SPACING) % LENGTH) + LENGTH) % LENGTH;
  const leg = LEGS.findLast(({ begins }) => begins <= along)!;
  const share = (along - leg.begins) / leg.length;
  const across = leg.from[0] + (leg.to[0] - leg.from[0]) * share;
  const out = leg.from[1] + (leg.to[1] - leg.from[1]) * share;
  const facing = at < STANDS_UNTIL ? 1 - smooth((at - STANDS_UNTIL + TURNS_IN) / TURNS_IN) : smooth((at - TURNS_FROM) / TURNS_IN);
  const isWalking = at > STANDS_UNTIL && at < TURNS_FROM;
  return { at: [side * across, HALL.floor, out], turn: turnTowards(side * leg.turn, TOWARDS_THE_ORGAN, facing), sway: isWalking ? 0.045 * Math.sin(at * Math.PI) : 0 };
}
