import type { Carver } from "../../world/carver.ts";
import { BALL_TRACK_PROPS } from "./ballTrack.ts";
import { ESCALATOR_PROPS } from "./escalator.ts";
import { FRONT_PROPS } from "./mallFronts.ts";
import { FURNITURE_PROPS } from "./mallFurniture.ts";
import { SHUTTER_PROPS } from "./mallShutters.ts";
import { SLOT_PROPS } from "./mallSlots.ts";
import { STOREY_PROPS } from "./mallStorey.ts";
import { TRIM_PROPS } from "./mallTrim.ts";

export const MALL_PROPS: Readonly<Record<string, () => Carver>> = { ...STOREY_PROPS, ...TRIM_PROPS, ...FRONT_PROPS, ...SHUTTER_PROPS, ...SLOT_PROPS, ...ESCALATOR_PROPS, ...BALL_TRACK_PROPS, ...FURNITURE_PROPS };
