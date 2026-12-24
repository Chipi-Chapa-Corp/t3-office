import type { Recipes } from "../venue.ts";
import { wisp } from "../kitchen/steam.ts";
import { DISHES } from "./bowl.ts";
import { counter, lantern, stool, TABLE } from "./counter.ts";
import { brothPot, burner, chiliBraid, garlicBraid, hearth, ladle, noodleBoiler, rack, strainer } from "./hearth.ts";
import { LARDER } from "./larder.ts";
import { PANTRY } from "./pantry.ts";

export const MODELS = {
  counter,
  stool,
  lantern,
  hearth,
  burner,
  broth_pot: brothPot,
  noodle_boiler: noodleBoiler,
  strainer,
  ladle,
  rack,
  garlic_braid: garlicBraid,
  chili_braid: chiliBraid,
  ...TABLE,
  ...LARDER,
  ...PANTRY,
  ...DISHES,
  wisp,
} satisfies Recipes;
