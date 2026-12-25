import { CHAPTER_PACKS, CHAPTERS } from "../underneath/index.ts";
import * as synthBuilder from "../homes/flats/synth_builder/places.ts";
import * as tramDriver from "../homes/flats/tram_driver/places.ts";
import * as library from "../venues/library/places.ts";
import * as pharmacy from "../venues/pharmacy/places.ts";
import { Package } from "../venues/venuePackage.ts";
import type { Elsewhere } from "./elsewhere.ts";

const PLACES = { ...CHAPTERS, ...tramDriver.PLACES, ...synthBuilder.PLACES, ...library.PLACES, ...pharmacy.PLACES };
const PACKS = { ...CHAPTER_PACKS, ...tramDriver.PLACE_PACKS, ...synthBuilder.PLACE_PACKS, ...library.PLACE_PACKS, ...pharmacy.PLACE_PACKS };

export function orderPlace(name: string): Package<Elsewhere> {
  return new Package(PLACES[`./${name}/place.ts`]!, PACKS[`./${name}/models.ts`]!);
}
