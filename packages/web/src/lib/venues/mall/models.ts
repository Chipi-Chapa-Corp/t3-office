import type { Carver } from "../../world/carver.ts";
import { FLORA_RECIPES, type PlantName } from "../../world/flora.ts";
import type { Answer } from "../../world/register.ts";
import type { Model, Recipes } from "../venue.ts";
import { BALL_TRACK_PROPS } from "./ballTrack.ts";
import { ESCALATOR_PROPS } from "./escalator.ts";
import { FRONT_PROPS } from "./mallFronts.ts";
import { FURNITURE_PROPS } from "./mallFurniture.ts";
import { MALL_SEATS } from "./mallSeats.ts";
import { SHUTTER_PROPS } from "./mallShutters.ts";
import { STOREY_PROPS } from "./mallStorey.ts";
import { TRIM_PROPS } from "./mallTrim.ts";

const PLANTS: readonly PlantName[] = ["linden", "cherry", "fern", "salvia", "moor_grass"];
const IN_USE = new Set([...Object.keys(MALL_SEATS), "ball_hopper", "run_ball", "escalator", "escalator_step", "lift_shaft", "lift_car", "lift_gate"]);

const mapModels = <From>(record: Readonly<Record<string, From>>, turn: (value: From) => () => Model): Recipes => Object.fromEntries(Object.entries(record).map(([name, value]) => [name, turn(value)]));
const shell = (make: () => Carver) => (): Model => {
  const carver = make();
  return { build: () => carver.build(), buildCaster: () => carver.buildCaster(), isShell: true };
};
const { ball_basin, run_ball, ...hanging } = BALL_TRACK_PROPS;

export const MODELS: Recipes = {
  ...mapModels({ ...STOREY_PROPS, ...TRIM_PROPS, ...FRONT_PROPS, ...SHUTTER_PROPS, ...ESCALATOR_PROPS, ...hanging }, shell),
  ...FURNITURE_PROPS,
  ball_basin: ball_basin!,
  run_ball: run_ball!,
  ...Object.fromEntries(PLANTS.map((name) => [name, () => ({ build: FLORA_RECIPES[name], buildCaster: () => null })])),
};
export const ANSWERS: Readonly<Record<string, Answer>> = Object.fromEntries(Object.keys(MODELS).map((name) => [name, IN_USE.has(name) ? "use" : PLANTS.some((plant) => plant === name) ? "grown" : "built in"]));
