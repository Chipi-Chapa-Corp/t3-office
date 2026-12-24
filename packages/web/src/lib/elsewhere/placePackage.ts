import { CHAPTER_PACKS, CHAPTERS } from "../underneath/index.ts";
import * as pharmacy from "../venues/pharmacy/places.ts";
import { Package } from "../venues/venuePackage.ts";
import type { Elsewhere } from "./elsewhere.ts";

const PLACES = { ...CHAPTERS, ...pharmacy.PLACES };
const PACKS = { ...CHAPTER_PACKS, ...pharmacy.PLACE_PACKS };

export function orderPlace(name: string): Package<Elsewhere> {
  return new Package(PLACES[`./${name}/place.ts`]!, PACKS[`./${name}/models.ts`]!);
}
