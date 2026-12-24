import { KNOCK_BEATS } from "../motif.ts";

export const LONGEST_PAUSE = 2.6;
export const PATIENCE = 3;
const [FIRST, SECOND, THIRD] = KNOCK_BEATS;
const RHYTHM = (THIRD - SECOND) / (SECOND - FIRST);
const SLACK = 1.55;

export type Answer = "listens" | "repeats" | "opens";

export function answerTo(knocks: readonly number[], misses: number): Answer {
  const [first, second, third] = knocks.slice(-3);
  if (first === undefined) return "listens";
  if (second === undefined) return misses === 0 ? "repeats" : "listens";
  if (third === undefined) return "listens";
  const rhythm = (third - second) / (second - first);
  return misses >= PATIENCE || (rhythm > RHYTHM / SLACK && rhythm < RHYTHM * SLACK) ? "opens" : "repeats";
}
