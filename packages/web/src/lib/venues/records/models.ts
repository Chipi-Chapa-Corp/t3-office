import type { Recipes } from "../venue.ts";
import { FITTINGS } from "./fittings.ts";
import { PIT_MODELS } from "./pit.ts";
import { SHELL } from "./shell.ts";
import { SLEEVES } from "./sleeves.ts";

export const MODELS = { ...SHELL, ...PIT_MODELS, ...FITTINGS, ...SLEEVES } satisfies Recipes;
