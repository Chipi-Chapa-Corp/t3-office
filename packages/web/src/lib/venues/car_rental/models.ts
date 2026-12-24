import type { Answer } from "../../world/register.ts";
import type { Recipes } from "../venue.ts";
import { BOARDS } from "./board.ts";
import { FURNITURE } from "./furniture.ts";
import { KEYS } from "./keys.ts";
import { TOYS } from "./toys.ts";

export const MODELS = { ...BOARDS, ...KEYS, ...TOYS, ...FURNITURE } satisfies Recipes;

export const ANSWERS = {
  key_board: "built in",
  hook_bulb: "built in",
  winding_key: "take",
  key_chains: "out of reach",
  key_spider: "take",
  key_riviera: "take",
  key_woody: "take",
  key_pickup: "take",
  key_scooter: "take",
  toy_spider: "take",
  toy_riviera: "take",
  toy_woody: "take",
  toy_pickup: "take",
  toy_scooter: "take",
  toy_stand: "built in",
  counter: "built in",
  ledger: "owes use",
  desk_bell: "use",
  bell_button: "use",
  settee: "use",
  tyre_table: "built in",
  petrol_pump: "use",
  pump_globe: "use",
  town_map: "built in",
  number_plates: "built in",
  wall_clock: "built in",
  hour_hand: "built in",
  minute_hand: "built in",
  dome_lamp: "out of reach",
} satisfies Readonly<Record<keyof typeof MODELS, Answer>>;
