import { cookedFor, donenessOf, type Heat, type Made } from "../kitchen/cooking.ts";
import { type Broth, BROTHS, type Filling, FILLINGS } from "./heaps.ts";

export const NOODLE_BATH: Heat = { on: "in", off: "out", done: 8, burnt: 20 };

const isBroth = (what: string): what is Broth => what in BROTHS;
const isFilling = (what: string): what is Filling => what in FILLINGS;

export function contentOf(made: Made): { readonly broth: Broth | null; readonly fillings: readonly Filling[] } {
  const steps = made.map(({ what }) => what);
  return { broth: steps.find(isBroth) ?? null, fillings: [...new Set(steps.filter(isFilling))] };
}

export function canTake(made: Made, what: string): boolean {
  const { broth, fillings } = contentOf(made);
  if (isBroth(what)) return broth === null;
  return isFilling(what) && broth !== null && !fillings.includes(what);
}

export function firmnessOf(made: Made, now: number): number {
  return donenessOf(cookedFor(made, NOODLE_BATH, now), NOODLE_BATH);
}
