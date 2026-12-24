import type { Recipes } from "../../../venues/venue.ts";
import type { Answer } from "../../../world/register.ts";
import { shapeTramDriver } from "../../homes/tramDriver.ts";
import { TRAM_DRIVER_PROPS } from "../../props/tramDriver.ts";
import { wallsOf } from "../../walls.ts";
import { flatAt } from "../index.ts";
import { sharedModels } from "../pack.ts";

const SHARED = sharedModels(
  "home_basin", "home_bed", "home_bulb", "home_burner", "home_ceiling_lamp", "home_chair", "home_cheese", "home_clothes", "home_curtain", "home_doormat", "home_drawer", "home_fridge", "home_fridge_door", "home_geranium", "home_jar", "home_kettle", "home_key", "home_milk",
  "home_mug", "home_nightstand", "home_plates", "home_puff", "home_radiator", "home_rug", "home_shoes", "home_sink", "home_stove", "home_stream", "home_table", "home_toilet", "home_tub", "home_valve", "home_wardrobe", "home_wardrobe_door",
);

export const MODELS: Recipes = { ...SHARED.models, ...TRAM_DRIVER_PROPS };
export const WALLS = wallsOf(flatAt("south_street_63", "1b"), shapeTramDriver);

export const ANSWERS: Readonly<Record<string, Answer>> = {
  ...SHARED.answers,
  tram_shelf: "out of reach",
  tram_bridge: "out of reach",
  tram_bend: "out of reach",
  tram_portal: "out of reach",
  tram_model: "use",
  tram_front: "use",
  tram_roll_0: "use",
  tram_roll_1: "use",
  tram_roll_2: "use",
  tram_roll_3: "use",
  tram_controller: "use",
  tram_crank: "use",
  tram_stool: "use",
  tram_bench: "use",
  tram_stop: "use",
  tram_cap: "owes take",
  tram_uniform: "owes take",
  tram_map: "use",
  tram_clock: "use",
  tram_hour_hand: "use",
  tram_minute_hand: "use",
  tram_map_light: "use",
  tram_workbench: "use",
  tram_workbench_bulb: "use",
  tram_photo_0: "use",
  tram_photo_1: "use",
  tram_photo_2: "use",
  tram_photo_3: "use",
  tram_tickets: "use",
  tram_wheel: "use",
  tram_signal: "use",
  tram_signal_stop: "use",
  tram_signal_go: "use",
  tram_trunk: "use",
  tram_trunk_lid: "use",
  tram_numbers: "built in",
  tram_umbrellas: "owes take",
  tram_ticket: "use",
  tram_gong: "use",
  tram_gong_cord: "use",
  tram_display: "use",
  tram_rail: "built in",
  tram_bag: "owes take",
  tram_open: "use",
  tram_shell: "use",
  tram_tools: "owes take",
};
