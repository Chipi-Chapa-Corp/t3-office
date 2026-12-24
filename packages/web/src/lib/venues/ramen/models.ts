import type { Recipes } from "../venue.ts";
import { Carver } from "../../world/carver.ts";
import { noodleNest } from "../kitchen/ingredients.ts";
import { DISHES } from "./bowl.ts";
import { condiments, counter, lantern, setPlace, spoon, stool } from "./counter.ts";
import { brothPot, hearth, ladle, noodleBoiler, rack, strainerFull, strainerHung } from "./hearth.ts";
import { LARDER } from "./larder.ts";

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
  ...LARDER,
  ...DISHES,
  noodle_nest: () => {
    const a = new Carver(1328, 0.15);
    noodleNest(a, [0, 0, 0], 0.27, 13, 0.0165);
    return a;
  },
} satisfies Recipes;
