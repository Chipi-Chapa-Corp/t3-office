import type { Answer } from "../../world/register.ts";
import { LANE_MODELS } from "./laneModels.ts";
import { LOUNGE_MODELS } from "./loungeModels.ts";
import { ROOM_MODELS } from "./roomModels.ts";
import { SIGN_MODELS } from "./signModels.ts";

export const MODELS = { ...LANE_MODELS, ...ROOM_MODELS, ...LOUNGE_MODELS, ...SIGN_MODELS };

export const ANSWERS = {
  lane: "built in",
  capping: "built in",
  kickback: "built in",
  approach: "built in",
  pin: "use",
  mask: "built in",
  ball: "use",
  rib: "built in",
  ball_return: "use",
  sofa: "use",
  score_table: "built in",
  soda: "owes take",
  scoreboard: "use",
  shoe_counter: "owes use",
  shoe_wall: "built in",
  shoes: "owes take",
  railing: "built in",
  soda_bar: "owes use",
  pendant: "out of reach",
  pin_sweep: "use",
  pin_table: "use",
  trophies: "out of reach",
  stairs: "built in",
  clock: "out of reach",
  pennants: "out of reach",
  league_photo: "built in",
  champion_photo: "built in",
  neon_disc: "built in",
  neon_pin: "built in",
  neon_star: "built in",
} satisfies Readonly<Record<keyof typeof MODELS, Answer>>;
