import type { SharedNotes } from "../venue.ts";
import { type Item, type Meal, readMeal } from "./meal.ts";

const HOUSE: readonly (readonly Item[])[] = [
  ["shoyu", "noodles", "pork", "egg", "seaweed", "naruto", "bamboo", "scallions"],
  ["miso", "noodles", "pork", "corn", "butter", "seaweed", "scallions"],
  ["tonkotsu", "noodles", "egg", "pork", "seaweed", "chili"],
];
const SERVED = [0, 3, 4, 6, 8];

export function houseMealAt(seat: number): Meal | null {
  const nth = SERVED.indexOf(seat);
  return nth < 0 ? null : { bowl: nth % HOUSE.length, items: HOUSE[nth % HOUSE.length]!, mouthfuls: 0 };
}

export interface Served {
  readonly at: number;
  readonly meal: Meal | null;
  readonly seconds: number;
}

export function servedAt(notes: SharedNotes, seat: number, clock: number): Served {
  const note = notes.read(`bowl${seat}`);
  return { at: note?.at ?? 0, meal: readMeal(note, houseMealAt(seat)), seconds: note ? Math.max(0, clock - note.at / 1000) : Infinity };
}
