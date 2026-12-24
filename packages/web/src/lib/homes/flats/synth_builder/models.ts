import type { Recipes } from "../../../venues/venue.ts";
import type { Answer } from "../../../world/register.ts";
import { shapeSynthBuilder } from "../../homes/synthBuilder.ts";
import { SYNTH_BUILDER_PROPS } from "../../props/synthBuilder.ts";
import { wallsOf } from "../../walls.ts";
import { flatAt } from "../index.ts";
import { sharedModels } from "../pack.ts";

const SHARED = sharedModels(
  "home_basin", "home_bulb", "home_burner", "home_ceiling_lamp", "home_chair", "home_counter", "home_doormat", "home_drawer", "home_fridge", "home_fridge_door", "home_jar", "home_kettle", "home_key", "home_milk", "home_mug", "home_puff", "home_rug", "home_shoes", "home_sink", "home_stove", "home_stream",
  "home_toilet", "home_tub",
);

export const MODELS: Recipes = { ...SHARED.models, ...SYNTH_BUILDER_PROPS };
export const WALLS = wallsOf(flatAt("south_street_63", "2b"), shapeSynthBuilder);

export const ANSWERS: Readonly<Record<string, Answer>> = {
  ...SHARED.answers,
  synth_wall_0: "use",
  synth_wall_1: "use",
  synth_gap: "use",
  synth_answer: "use",
  synth_clash: "use",
  synth_sequencer: "use",
  synth_pad: "use",
  synth_pad_on: "use",
  synth_pad_now: "use",
  synth_iron: "use",
  synth_keys: "use",
  synth_desk: "built in",
  synth_speaker: "use",
  synth_foam: "built in",
  synth_cords: "owes take",
  synth_plant: "use",
  synth_bed: "use",
  synth_lava: "use",
  synth_neon: "use",
  synth_drawers: "use",
  synth_drawer: "use",
  synth_parts: "owes take",
  synth_reel: "owes take",
  synth_module: "owes take",
  synth_solder: "owes take",
  synth_crate: "owes take",
  synth_panel: "owes take",
  synth_tapes: "use",
  synth_tape: "use",
  synth_poster_0: "built in",
  synth_poster_1: "built in",
};
