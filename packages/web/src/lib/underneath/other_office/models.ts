import type { Recipes } from "../../venues/venue.ts";
import { FABRIC } from "./fabric.ts";
import { FITTINGS } from "./fittings.ts";
import { airy, block, stating } from "../solids.ts";
import { SHEETS } from "./sheets.ts";

export const MODELS = {
  ...stating(FABRIC, {
    ...airy("floor_tile", "room_floor", "wall_panel", "wall_post", "wall_earth", "earth_plain", "earth_roots", "earth_bones", "broken_edge", "rope_rail", "pit_wall"),
    buried_door: [block(-0.6, 0.6, -0.6, 0.4, 2)],
  }),
  ...stating(FITTINGS, airy("gate", "gate_slot", "prints", "prints_glow", "cup", "saucer", "crank_arm", "deck", "cable", "plank", "typewriter", "desk_lamp", "pendant", "staff_board", "clock_face", "clock_hand", "dust", "ticket")),
  ...SHEETS,
} satisfies Recipes;
