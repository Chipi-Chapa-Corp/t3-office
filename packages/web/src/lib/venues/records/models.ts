import type { Answer } from "../../world/register.ts";
import type { Recipes } from "../venue.ts";
import { FITTINGS } from "./fittings.ts";
import { PIT_MODELS } from "./pit.ts";
import { SHELL } from "./shell.ts";
import { SLEEVES } from "./sleeves.ts";

export const MODELS = { ...SHELL, ...PIT_MODELS, ...FITTINGS, ...SLEEVES } satisfies Recipes;

export const ANSWERS: Readonly<Record<string, Answer>> = {
  floor: "built in",
  panel: "built in",
  wall_front: "built in",
  ceiling: "built in",
  rail: "built in",
  horn: "built in",
  poster_bin: "built in",
  made_here: "built in",
  plant: "built in",
  rug: "built in",
  neon: "out of reach",
  halo: "out of reach",
  pendant: "out of reach",
  frame: "out of reach",
  pit: "use",
  pit_seat: "use",
  console: "use",
  fader: "use",
  arm: "use",
  disc: "use",
  shell: "use",
  till: "use",
  drum: "use",
  barrel: "use",
  pin: "use",
  cursor: "use",
  stool: "use",
  crate: "use",
  cushion: "take",
  gold: "take",
  headphones: "take",
  bag: "take",
  brush: "take",
  dancer: "alive",
  ...Object.fromEntries(Object.keys(SLEEVES).map((sleeve) => [sleeve, "use"])),
};
