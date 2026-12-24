import { paintDressings } from "./dressings.ts";
import { paintMurals } from "./murals.ts";
import { paintRooms } from "./rooms.ts";
import { openSheets, type Painted } from "./sheet.ts";
import { paintWeaves } from "./weaves.ts";

export function paintPatterns(): Painted {
  const painted = openSheets();
  paintWeaves(painted.weaves);
  paintRooms(painted.pictures);
  paintDressings(painted.pictures);
  paintMurals(painted.murals);
  return painted;
}
