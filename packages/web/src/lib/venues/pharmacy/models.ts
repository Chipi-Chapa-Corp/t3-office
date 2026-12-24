import type { Answer } from "../../world/register.ts";
import type { Recipes } from "../venue.ts";
import { FURNITURE } from "./furniture.ts";
import { WARES } from "./wares.ts";

export const MODELS = { ...FURNITURE, ...WARES } satisfies Recipes;

export const ANSWERS = {
  counter_segment: "built in",
  still_kettle: "out of reach",
  glass_coil: "built in",
  phial_wall: "built in",
  drawer_chest: "owes use",
  jar_shelf: "owes use",
  window_table: "built in",
  waiting_bench: "use",
  globe_lamp: "out of reach",
  green_cross: "built in",
  herb_bunch: "out of reach",
  counter_jar: "use",
  jar_label_0: "use",
  jar_label_1: "use",
  jar_label_2: "use",
  jar_label_3: "use",
  jar_label_4: "use",
  jar_label_5: "use",
  jar_label_6: "use",
  jar_label_7: "use",
  jar_label_8: "use",
  marble_mortar: "use",
  mortar_powder: "use",
  stone_pestle: "use",
  flask_stand: "use",
  flask_liquid: "use",
  coil_drop: "out of reach",
  phial: "owes take",
  shelf_jar: "owes take",
  shelf_bottle: "owes take",
  show_globe: "owes take",
  brass_balance: "owes use",
  bubble: "out of reach",
  ember: "out of reach",
  crescent: "out of reach",
  blossom: "grown",
  puff: "out of reach",
  star: "out of reach",
  music_note: "out of reach",
  flake: "out of reach",
} satisfies Readonly<Record<keyof typeof MODELS, Answer>>;
