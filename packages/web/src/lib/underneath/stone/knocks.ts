import { KNOCK_BEATS } from "../motif.ts";

export const LONGEST_PAUSE = 2.6;
export const PATIENCE = 3;
const [FIRST, SECOND, THIRD] = KNOCK_BEATS;
export const READ_OUT = (THIRD - SECOND) / (SECOND - FIRST);
export const READ_BACK = 1 / READ_OUT;
const SLACK = 1.55;

export type Answer = "listens" | "repeats" | "opens";

export function answerTo(knocks: readonly number[], misses: number, wanted = READ_OUT): Answer {
  const [first, second, third] = knocks.slice(-3);
  if (first === undefined) return "listens";
  if (second === undefined) return misses === 0 ? "repeats" : "listens";
  if (third === undefined) return "listens";
  const rhythm = (third - second) / (second - first);
  return misses >= PATIENCE || (rhythm > wanted / SLACK && rhythm < wanted * SLACK) ? "opens" : "repeats";
}
