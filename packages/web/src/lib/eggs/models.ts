import type { Recipes } from "../venues/venue.ts";
import { TOWN_EASTER_EGG_PROPS } from "../world/easterEggProps.ts";
import { SKETCHES } from "./models/sketches.ts";

export const MODELS = { ...SKETCHES, box_ghost: TOWN_EASTER_EGG_PROPS.tardis } satisfies Recipes;
