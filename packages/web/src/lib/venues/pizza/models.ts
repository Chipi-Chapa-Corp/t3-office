import type { Answer } from "../../world/register.ts";
import { wisp } from "../kitchen/steam.ts";
import type { Recipes } from "../venue.ts";
import { basilPot, floorMat, lamp, marble, oilCan, TUBS, turntable } from "./marble.ts";
import { flame, oven, peel, woodPile } from "./oven.ts";
import { SLICE } from "./slices.ts";
import { STORES } from "./stores.ts";

export const MODELS = {
  marble,
  turntable,
  ...TUBS,
  basil_pot: basilPot,
  oil_can: oilCan,
  floor_mat: floorMat,
  oven_mat: floorMat,
  lamp,
  oven,
  flame,
  peel,
  wood_pile: woodPile,
  ...SLICE,
  ...STORES,
  wisp,
} satisfies Recipes;

export const ANSWERS = {
  marble: "built in",
  turntable: "use",
  tub_sauce: "use",
  tub_cheese: "use",
  tub_salami: "use",
  tub_mushrooms: "use",
  tub_olives: "use",
  basil_pot: "use",
  oil_can: "owes take",
  floor_mat: "use",
  oven_mat: "use",
  lamp: "built in",
  oven: "use",
  flame: "use",
  peel: "use",
  wood_pile: "owes take",
  crust_slice: "use",
  sauce_slice: "use",
  cheese_slice: "use",
  salami_slice: "use",
  mushroom_slice: "use",
  olive_slice: "use",
  basil_slice: "use",
  dough_ball: "use",
  thrown_dough: "use",
  prep_bench: "built in",
  dough_tray: "owes take",
  tomato_can: "owes take",
  wall_shelf: "built in",
  salami_string: "owes take",
  pizza_box: "owes take",
  flour_sack: "owes take",
  tomato_crate: "owes take",
  soda_fridge: "owes use",
  menu_board: "built in",
  tally: "use",
  peel_rack: "built in",
  cheese_wheel: "owes take",
  wisp: "backdrop",
} satisfies Readonly<Record<keyof typeof MODELS, Answer>>;
