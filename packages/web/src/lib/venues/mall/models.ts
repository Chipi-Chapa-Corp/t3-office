import type { Carver } from "../../world/carver.ts";
import { ACROSS_RECIPES, FLORA_RECIPES, type PlantName } from "../../world/flora.ts";
import { ACROSS_SUFFIX } from "../../world/kitFormat.ts";
import type { Answer } from "../../world/register.ts";
import type { Recipes } from "../venue.ts";
import { BALL_TRACK_PROPS } from "./ballTrack.ts";
import { ESCALATOR_PROPS } from "./escalator.ts";
import { FRONT_PROPS } from "./mallFronts.ts";
import { FURNITURE_PROPS } from "./mallFurniture.ts";
import { MALL_SEATS } from "./mallSeats.ts";
import { SHUTTER_PROPS } from "./mallShutters.ts";
import { SLOT_PROPS } from "./mallSlots.ts";
import { STOREY_PROPS } from "./mallStorey.ts";
import { TRIM_PROPS } from "./mallTrim.ts";

const PLANTS: readonly PlantName[] = ["linden", "cherry", "fern", "salvia", "moor_grass"];
const IN_USE = new Set([...Object.keys(MALL_SEATS), "ball_hopper", "run_ball", "escalator", "escalator_step", "lift_shaft", "lift_car", "lift_gate", "shutter_grip", "shutter_slot", "shutter_flap"]);

const mapModels = (models: Readonly<Record<string, () => Carver>>, turn: (carver: Carver) => Carver): Recipes => Object.fromEntries(Object.entries(models).map(([name, make]) => [name, () => turn(make())]));
const { ball_basin, run_ball, ...hanging } = BALL_TRACK_PROPS;
const GROWN: Recipes = Object.fromEntries(
  [...PLANTS.map((name) => [name, FLORA_RECIPES[name]] as const), ...Object.entries(ACROSS_RECIPES).map(([name, build]) => [name + ACROSS_SUFFIX, build] as const)].map(([name, build]) => [name, () => ({ build, buildCaster: () => null })]),
);

export const MODELS: Recipes = {
  ...mapModels({ ...STOREY_PROPS, ...TRIM_PROPS, ...FRONT_PROPS, ...SHUTTER_PROPS, ...SLOT_PROPS, ...ESCALATOR_PROPS, ...hanging }, (carver) => carver.standAs([])),
  ...FURNITURE_PROPS,
  ball_basin: ball_basin!,
  run_ball: run_ball!,
  ...GROWN,
};
export const ANSWERS: Readonly<Record<string, Answer>> = Object.fromEntries(Object.keys(MODELS).map((name) => [name, IN_USE.has(name) ? "use" : name in GROWN ? "grown" : "built in"]));
