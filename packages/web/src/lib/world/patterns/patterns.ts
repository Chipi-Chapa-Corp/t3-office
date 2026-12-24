import { paintDressings } from "./dressings.ts";
import { paintMurals } from "./murals.ts";
import { paintRooms } from "./rooms.ts";
import { MURALS, openSheet, type Painted, PICTURES, WEAVES } from "./sheet.ts";
import { paintWeaves } from "./weaves.ts";

export function paintPatterns(): Painted {
  const painted = { weaves: openSheet(WEAVES), pictures: openSheet(PICTURES), murals: openSheet(MURALS) };
  paintWeaves(painted.weaves);
  paintRooms(painted.pictures);
  paintDressings(painted.pictures);
  paintMurals(painted.murals);
  return painted;
}
