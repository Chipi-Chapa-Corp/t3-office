import type { Bench } from "@t3-office/protocol";
import { BOWL_INSIDE, SURFACE } from "./bowl.ts";
import { type Broth, BROTHS, type Filling, FILLINGS, type Lump, lump, sized } from "./heaps.ts";

export type Item = Broth | Filling;

export interface Meal {
  readonly bowl: number;
  readonly items: readonly Item[];
  readonly mouthfuls: number;
}

export const POTTERY = [0x23365c, 0xb23a2a, 0x26262a, 0xe9dcc0, 0x3f6f62] as const;
export const MOUTHFULS = 6;
export const MENU = { shoyu: "s", miso: "m", tonkotsu: "t", noodles: "n", pork: "p", egg: "e", seaweed: "w", naruto: "f", bamboo: "b", scallions: "o", corn: "c", butter: "u", chili: "h" } as const satisfies Readonly<Record<Item, string>>;
export const ITEMS = Object.keys(MENU) as readonly Item[];
const DREGS = 0.12;
const byLetter = new Map(ITEMS.map((item) => [MENU[item] as string, item]));

export const isBroth = (item: Item): item is Broth => item in BROTHS;
export const isEaten = ({ mouthfuls }: Meal): boolean => mouthfuls === MOUTHFULS;

export const writeMeal = ({ bowl, items, mouthfuls }: Meal): string => `${bowl}${mouthfuls}${items.map((item) => MENU[item]).join("")}`;

export function readMeal(note: Pick<Bench, "work"> | null, house: Meal | null): Meal | null {
  if (!note) return house;
  const [bowl, mouthfuls, ...letters] = note.work;
  return { bowl: Number(bowl), mouthfuls: Number(mouthfuls), items: letters.map((letter) => byLetter.get(letter)!) };
}

export const takes = ({ items, mouthfuls }: Meal, item: Item): boolean => mouthfuls === 0 && !items.some((one) => one === item || (isBroth(one) && isBroth(item)));
export const canSlurp = (meal: Meal): boolean => !isEaten(meal) && meal.items.some((item) => item === "noodles" || isBroth(item));

function insideAt(height: number): number {
  const above = BOWL_INSIDE.findIndex(([, z]) => z >= height);
  const [[lowRadius, low], [highRadius, high]] = [BOWL_INSIDE[above - 1]!, BOWL_INSIDE[above]!];
  return lowRadius + ((highRadius - lowRadius) * (height - low)) / (high - low);
}

const FULL = insideAt(SURFACE);

function sunkTo(lumps: readonly Lump[], fill: number): readonly Lump[] {
  const level = DREGS + (SURFACE - DREGS) * fill;
  return sized(lumps, insideAt(level) / FULL, [0, 0, level - SURFACE]);
}

export const servedBowl = (bowl: number): readonly Lump[] => [lump("bowl", [0, 0, 0], [0, 0, 0], POTTERY[bowl])];

export function contentOf(item: Item): readonly Lump[] {
  return isBroth(item) ? [lump("broth", [0, 0, 0], [0, 0, 0], BROTHS[item])] : FILLINGS[item];
}

export function leftOf({ items, mouthfuls }: Meal): readonly Item[] {
  const left = 1 - mouthfuls / MOUTHFULS;
  const toppings = items.filter((item) => !isBroth(item) && item !== "noodles");
  const kept = new Set<Item>(toppings.slice(0, Math.ceil(toppings.length * left)));
  return left === 0 ? [] : items.filter((item) => isBroth(item) || item === "noodles" || kept.has(item));
}

export function filled(meal: Meal, item: Item, poured: number): readonly Lump[] {
  return sunkTo(contentOf(item), isBroth(item) ? Math.min(poured, 1 - meal.mouthfuls / MOUTHFULS) : 1 - meal.mouthfuls / MOUTHFULS);
}
