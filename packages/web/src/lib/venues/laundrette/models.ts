import type { Recipes } from "../venue.ts";
import { FITTINGS } from "./fittings.ts";
import { GOODS } from "./goods.ts";
import { MACHINES } from "./machines.ts";
import { SHELL } from "./shell.ts";

export const MODELS = { ...SHELL, ...MACHINES, ...GOODS, ...FITTINGS } satisfies Recipes;
