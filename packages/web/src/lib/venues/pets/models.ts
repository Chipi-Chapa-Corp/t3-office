import type { Answer } from "../../world/register.ts";
import type { Recipes } from "../venue.ts";
import { FEATHERED } from "./feathered.ts";
import { FURNITURE } from "./furniture.ts";
import { FURRY } from "./furry.ts";
import { PADDOCKS } from "./paddocks.ts";
import { SHELL } from "./shell.ts";
import { TANK } from "./tank.ts";

export const MODELS = { ...SHELL, ...TANK, ...PADDOCKS, ...FURNITURE, ...FURRY, ...FEATHERED } satisfies Recipes;
