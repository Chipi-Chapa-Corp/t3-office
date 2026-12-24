import type { Answer } from "../../world/register.ts";
import type { Recipes } from "../venue.ts";
import { FITTINGS } from "./fittings.ts";
import { GOODS } from "./goods.ts";
import { MACHINES } from "./machines.ts";
import { SHELL } from "./shell.ts";

export const MODELS = { ...SHELL, ...MACHINES, ...GOODS, ...FITTINGS } satisfies Recipes;

export const ANSWERS = {
  laundrette_side: "built in",
  laundrette_back: "built in",
  laundrette_hull: "built in",
  laundrette_front: "built in",
  laundrette_door: "owes use",
  washer_front: "use",
  washer_drum: "built in",
  washer_door: "use",
  washer_wall: "built in",
  dryer_house: "built in",
  dryer_wheel: "use",
  soap_scoop: "use",
  wash_lump: "use",
  wash_twist: "use",
  laundry_basket: "owes take",
  towel: "owes take",
  odd_sock: "owes take",
  wet_sheet: "use",
  cushion: "owes take",
  magazine: "owes take",
  desk_bell: "owes take",
  soap_scale: "owes use",
  care_signs: "built in",
  soap_box: "owes take",
  rubber_duck: "owes take",
  flat_iron: "owes take",
  hung_tee: "owes take",
  hung_dress: "owes take",
  hung_coat: "owes take",
  foam: "built in",
  soap_silos: "use",
  grandstand: "owes use",
  soap_bar: "built in",
  folding_table: "owes use",
  laundry_trolley: "use",
  sock_board: "built in",
  wash_lamp: "out of reach",
  wash_fern: "grown",
  rail_track: "out of reach",
  wash_bench: "owes use",
  drying_lines: "built in",
  towel_board: "built in",
  wet_mosaic: "built in",
  floor_drain: "built in",
} satisfies Readonly<Record<keyof typeof MODELS, Answer>>;
