import type { Recipes } from "../venue.ts";
import { BOWL } from "./bowl.ts";
import { condiments, counter, lantern, setPlace, spoon, stool } from "./counter.ts";
import { brothPot, hearth, ladle, noodleBoiler, rack, strainerFull, strainerHung } from "./hearth.ts";
import { LARDER, TRAYS } from "./larder.ts";

export const MODELS = {
  counter,
  stool,
  condiments,
  place_mat: setPlace,
  spoon,
  lantern,
  hearth,
  broth_pot: brothPot,
  noodle_boiler: noodleBoiler,
  strainer: strainerFull,
  strainer_hung: strainerHung,
  ladle,
  rack,
  ...TRAYS,
  ...LARDER,
  ...BOWL,
} satisfies Recipes;
