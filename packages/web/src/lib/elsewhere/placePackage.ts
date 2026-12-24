import { CHAPTER_PACKS, CHAPTERS } from "../underneath/index.ts";
import { PLACE_PACKS, PLACES } from "../venues/places.ts";
import { Package } from "../venues/venuePackage.ts";
import type { Elsewhere } from "./elsewhere.ts";

const [plans, packs] = [{ ...CHAPTERS, ...PLACES }, { ...CHAPTER_PACKS, ...PLACE_PACKS }];
const FOLDERS = new Map(Object.keys(plans).map((file) => {
  const folder = file.slice(0, file.lastIndexOf("/"));
  return [folder.slice(folder.lastIndexOf("/") + 1), folder];
}));

export function orderPlace(name: string): Package<Elsewhere> {
  const folder = FOLDERS.get(name)!;
  return new Package(plans[`${folder}/place.ts`]!, packs[`${folder}/models.ts`]!);
}
