import { CHAPTER_PACKS, CHAPTERS } from "../underneath/index.ts";
import { Package } from "../venues/venuePackage.ts";
import type { Elsewhere } from "./elsewhere.ts";

export function orderPlace(name: string): Package<Elsewhere> {
  return new Package(CHAPTERS[`./${name}/place.ts`]!, CHAPTER_PACKS[`./${name}/models.ts`]!);
}
