import { LANE_MODELS } from "./laneModels.ts";
import { ROOM_MODELS } from "./roomModels.ts";

export const MODELS = { ...LANE_MODELS, ...ROOM_MODELS } as const;
