import type { Answer } from "../../world/register.ts";
import type { Recipes } from "../venue.ts";
import { FEATHERED } from "./feathered.ts";
import { FINNED } from "./finned.ts";
import { FURNITURE } from "./furniture.ts";
import { FURRY } from "./furry.ts";
import { GALLERY } from "./gallery.ts";
import { MURAL } from "./mural.ts";
import { PADDOCKS } from "./paddocks.ts";
import { SHELL } from "./shell.ts";
import { TANK } from "./tank.ts";

export const MODELS = { ...SHELL, ...MURAL, ...TANK, ...PADDOCKS, ...FURNITURE, ...FURRY, ...FEATHERED, ...FINNED, ...GALLERY } satisfies Recipes;

const answer = (reason: Answer, names: readonly string[]): Record<string, Answer> => Object.fromEntries(names.map((name) => [name, reason]));

export const ANSWERS: Readonly<Record<string, Answer>> = {
  ...answer("built in", ["floor", "socket", "den_floor", "shelf", "leash_rack", "den_side", "den_front", "rug", "tank_base", "tank_post", "meadow", "meadow_ramp", "lawn", "fence", "hurdle", "tunnel", "cage", "tally_board", "tally", "hay_bale", "umbrella_stand", "buffer", "boiler", "express_sign", "prints", "crumbs", "hay_house", "picket", "grille", "toy_basket"]),
  ...answer("out of reach", ["ledge", "beam", "sign", "mural", "den_roof", "pendant", "tank_lid", "tank_arch", "weed", "coral", "castle", "bubble", "flake"]),
  ...answer("grown", ["tree", "glowcap", "tuft"]),
  ...answer("use", ["curtain", "till", "food_bar", "stool", "parrot_stand", "start_bell", "bar", "wheel", "meadow_gate", "bowl", "cord", "bulb", "bulb_dark", "pebble"]),
  ...answer("take", [...Object.keys(GALLERY), "cushion", "pet_bed", "crates", "sack", "ball", "bear", "treats", "flakes", "lettuce", "seeds", "comb"]),
  ...answer("owes take", ["leash"]),
  ...answer("alive", Object.keys({ ...FURRY, ...FEATHERED, ...FINNED })),
};
