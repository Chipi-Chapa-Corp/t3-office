import { CHAPTER_PACKS, CHAPTERS } from "../underneath/index.ts";
import { ROOM_PACKS, ROOMS } from "../eggs/rooms.ts";
import { Package } from "../venues/venuePackage.ts";
import type { Elsewhere } from "./elsewhere.ts";

const PLACES = { ...CHAPTERS, ...ROOMS };
const PACKS = { ...CHAPTER_PACKS, ...ROOM_PACKS };

export function orderPlace(name: string): Package<Elsewhere> {
  return new Package(PLACES[`./${name}/place.ts`]!, PACKS[`./${name}/models.ts`]!);
}
