import { allAiry } from "../airy.ts";
import { ROOM_MODELS } from "./roomModels.ts";
import { THING_MODELS } from "./thingModels.ts";

export const MODELS = allAiry({ ...ROOM_MODELS, ...THING_MODELS });
