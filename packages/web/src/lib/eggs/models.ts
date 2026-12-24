import type { Recipes } from "../venues/venue.ts";
import { almanac, balloon, bullet, gate, stain } from "./models/curios.ts";
import { GOOSE_PIECES } from "./models/goose.ts";
import { pizza } from "./models/pizza.ts";
import { raven } from "./models/raven.ts";
import { SAUCER_PIECES } from "./models/saucer.ts";
import { SNITCH_PIECES } from "./models/snitch.ts";
import { SOUL_PIECES } from "./models/souls.ts";

const FORMS = {
  ...GOOSE_PIECES,
  ...SAUCER_PIECES,
  ...SNITCH_PIECES,
  ...SOUL_PIECES,
  red_balloon: balloon,
  roof_pizza: pizza,
  rune_gate: gate,
  bullet,
  blood_stain: stain,
  almanac,
  raven,
} satisfies Recipes;

export const MODELS = Object.fromEntries(Object.entries(FORMS).map(([name, carve]) => [name, () => carve().standAs([])])) as unknown as typeof FORMS;
