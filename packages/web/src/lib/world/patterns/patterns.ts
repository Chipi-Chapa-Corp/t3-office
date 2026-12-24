import { paintDressings } from "./dressings.ts";
import { paintMurals } from "./murals.ts";
import { paintRooms } from "./rooms.ts";
import { openSheet, type Painted, PICTURES, WEAVES } from "./sheet.ts";
import { paintWeaves } from "./weaves.ts";

export function paintPatterns(): Painted {
  const [weaves, pictures] = [openSheet(WEAVES), openSheet(PICTURES)];
  paintWeaves(weaves);
  paintRooms(pictures);
  paintDressings(pictures);
  paintMurals(pictures);
  return { weaves, pictures };
}
