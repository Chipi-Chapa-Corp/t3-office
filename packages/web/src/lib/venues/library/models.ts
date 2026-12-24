import { airy, stating } from "../../underneath/solids.ts";
import type { Answer } from "../../world/register.ts";
import type { Recipes } from "../venue.ts";
import { FURNITURE_MODELS } from "./furnitureModels.ts";
import { ROTUNDA_MODELS } from "./rotundaModels.ts";

const PLATE_MODELS = Object.keys(FURNITURE_MODELS).filter((name) => name.startsWith("lib_plate_"));

export const MODELS = stating<Recipes>(
  { ...ROTUNDA_MODELS, ...FURNITURE_MODELS },
  airy("lib_gallery", "lib_upper", "lib_rib", "lib_eye", "lib_rail", "lib_stop", "lib_recess", "lib_lamp", "lib_lectern", "lib_pencils", "lib_inkwell", ...PLATE_MODELS),
);

const PLATES = Object.fromEntries(PLATE_MODELS.map((name) => [name, "out of reach" as const]));

export const ANSWERS: Readonly<Record<string, Answer>> = {
  ...PLATES,
  lib_shelf: "use",
  lib_upper: "out of reach",
  lib_gallery: "out of reach",
  lib_column: "built in",
  lib_rib: "out of reach",
  lib_eye: "out of reach",
  lib_rail: "out of reach",
  lib_stop: "out of reach",
  lib_ladder: "use",
  lib_desk: "built in",
  lib_lectern: "use",
  lib_pencils: "use",
  lib_inkwell: "use",
  lib_table: "built in",
  lib_lamp: "use",
  lib_chair: "use",
  lib_stand: "use",
  lib_trolley: "built in",
  lib_recess: "use",
};
