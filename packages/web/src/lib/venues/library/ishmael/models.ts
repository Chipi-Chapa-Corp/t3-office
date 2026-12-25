import { allAiry } from "../airy.ts";
import { GEAR_MODELS } from "./gearModels.ts";
import { NIGHT_MODELS } from "./nightModels.ts";
import { SHIP_MODELS } from "./shipModels.ts";
import { WHALE_MODELS } from "./whaleModels.ts";

export const MODELS = allAiry({ ...SHIP_MODELS, ...GEAR_MODELS, ...WHALE_MODELS, ...NIGHT_MODELS });
