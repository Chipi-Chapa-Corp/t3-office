import type { Recipes } from "../../venues/venue.ts";
import { Carver } from "../../world/carver.ts";
import { airy, stating } from "../solids.ts";
import { mop } from "../typist.ts";
import { chimney, clock, drawers, gate, house, steeple } from "./houses.ts";
import { isle, line, mist, wedge } from "./isles.ts";
import { TOWERS } from "./townPlan.ts";
import { bell, bench, chain, crank, crate, lamp, moon, stall, winch } from "./works.ts";

const carve = (seed: number, rough: number, draw: (a: Carver) => void) => (): Carver => {
  const a = new Carver(seed, rough);
  draw(a);
  return a;
};

const CARVED = {
  isle_station: carve(9801, 0.3, isle(14, 12)),
  isle_square: carve(9802, 0.3, isle(12, 12)),
  isle_gate: carve(9803, 0.3, isle(12, 10)),
  house_narrow: carve(9804, 0.4, house(3.4, 5, [true, false, true, false])),
  house_wide: carve(9805, 0.4, house(4.2, 5.8, [false, false, false, true])),
  house_low: carve(9806, 0.4, house(3.8, 4.4, [false, true, false, false])),
  clock: carve(9807, 0.3, clock),
  steeple: carve(9808, 0.3, steeple),
  chimney: carve(9809, 0.4, chimney),
  shadow_clock: carve(9810, 0, wedge(TOWERS.clock)),
  shadow_steeple: carve(9811, 0, wedge(TOWERS.steeple)),
  shadow_chimney: carve(9812, 0, wedge(TOWERS.chimney)),
  winch: carve(9813, 0.2, winch),
  crank: carve(9814, 0.1, crank),
  moon: carve(9815, 0, moon),
  chain: carve(9816, 0.2, chain),
  lamp: carve(9817, 0.2, lamp),
  gate: carve(9818, 0.3, gate),
  drawers: carve(9826, 0.3, drawers),
  stall: carve(9819, 0.3, stall),
  crate: carve(9820, 0.3, crate),
  bench: carve(9821, 0.2, bench),
  bell: carve(9822, 0.4, bell),
  line: carve(9823, 0.3, line),
  mop: carve(9824, 0.1, mop),
  mist: carve(9825, 0, mist),
} satisfies Recipes;

export const MODELS: Recipes = stating(CARVED, airy(...(Object.keys(CARVED) as (keyof typeof CARVED)[])));
