import { cookedFor, donenessOf, type Heat, type Made } from "../kitchen/cooking.ts";
import type { BowlPart } from "./bowl.ts";

export const NOODLE_BATH: Heat = { on: "in", off: "out", done: 8, burnt: 20 };

export const BROTH = { shoyu: "broth_shoyu", miso: "broth_miso", tonkotsu: "broth_tonkotsu" } as const satisfies Readonly<Record<string, BowlPart>>;
export const FILLINGS = {
  noodles: "in_bowl_noodles",
  pork: "in_bowl_pork",
  egg: "in_bowl_egg",
  seaweed: "in_bowl_seaweed",
  naruto: "in_bowl_naruto",
  bamboo: "in_bowl_bamboo",
  scallions: "in_bowl_scallions",
  corn: "in_bowl_corn",
  butter: "in_bowl_butter",
  chili: "in_bowl_chili",
} as const satisfies Readonly<Record<string, BowlPart>>;

const isBroth = (what: string): what is keyof typeof BROTH => what in BROTH;
const isFilling = (what: string): what is keyof typeof FILLINGS => what in FILLINGS;

export function partsOf(made: Made): readonly BowlPart[] {
  const broth = made.find(({ what }) => isBroth(what))?.what;
  const fillings = new Set(made.map(({ what }) => what).filter(isFilling));
  return ["bowl", ...(broth && isBroth(broth) ? [BROTH[broth]] : []), ...[...fillings].map((filling) => FILLINGS[filling])];
}

export function canTake(made: Made, what: string): boolean {
  const hasBroth = made.some((step) => isBroth(step.what));
  if (isBroth(what)) return !hasBroth;
  return isFilling(what) && hasBroth && !made.some((step) => step.what === what);
}

export function firmnessOf(made: Made, now: number): number {
  return donenessOf(cookedFor(made, NOODLE_BATH, now), NOODLE_BATH);
}
