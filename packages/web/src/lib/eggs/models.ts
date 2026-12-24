import type { Recipes } from "../venues/venue.ts";
import { SKETCHES } from "./models/sketches.ts";

export const MODELS = { ...SKETCHES } satisfies Recipes;
