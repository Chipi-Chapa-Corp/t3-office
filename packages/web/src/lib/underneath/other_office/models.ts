import type { Recipes } from "../../venues/venue.ts";
import { FABRIC } from "./fabric.ts";
import { FITTINGS } from "./fittings.ts";
import { SHEETS } from "./sheets.ts";

export const MODELS = { ...FABRIC, ...FITTINGS, ...SHEETS } satisfies Recipes;
