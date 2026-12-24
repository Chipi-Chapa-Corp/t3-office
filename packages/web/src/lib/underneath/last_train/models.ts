import type { Recipes } from "../../venues/venue.ts";
import { INTERIOR_MODELS } from "./interiors.ts";
import { STATION_MODELS } from "./station.ts";

export const MODELS = { ...STATION_MODELS, ...INTERIOR_MODELS } satisfies Recipes;
