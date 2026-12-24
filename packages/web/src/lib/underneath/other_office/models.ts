import type { Recipes } from "../../venues/venue.ts";
import { FABRIC } from "./fabric.ts";
import { FITTINGS } from "./fittings.ts";

export const MODELS = { ...FABRIC, ...FITTINGS } satisfies Recipes;
