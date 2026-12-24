import type { Recipes } from "../../venues/venue.ts";
import { airy, block, pillar, stating } from "../solids.ts";
import { INTERIOR_MODELS } from "./interiors.ts";
import { INSIDE, STATION, TABLE } from "./sizes.ts";
import { STAFF_MODELS } from "./staff.ts";
import { STATION_MODELS } from "./station.ts";

const HALF = INSIDE.wide / 2;
const seat = (x: number, side: number) => block(x - 0.32, x + 0.32, side * 0.95 - 0.5, side * 0.95 + 0.5, 1.15);

export const MODELS = {
  ...stating(STATION_MODELS, {
    ...airy("platform_bay", "vault_bay", "far_wall", "rails", "platform_lamp", "great_clock", "long_hand", "short_hand", "red_hand", "coach", "bellows", "engine", "departures", "tunnel_mouth"),
    wall_bay: [block(-STATION.bay / 2, STATION.bay / 2, -0.2, 0.35, STATION.high)],
    column: [pillar(0.32, 3.9)],
    station_bench: [block(-1, 1, -0.28, 0.4, 0.95)],
  }),
  ...stating(INTERIOR_MODELS, {
    ...airy("shell", "ceiling_lamp", "end_wall", "gangway", "strap", "old_ticket", "water", "rainfall", "umbrella", "wheat", "path", "stars", "moon", "beanstalk", "thermos", "mop", "cake", "chandelier", "moon_lamp", "empty_box", "shelf", "cab", "brake", "drivers_cap", "cab_key", "streak", "tunnel", "roof"),
    seats: [seat(-0.78, -1), seat(-0.78, 1), seat(0.78, -1), seat(0.78, 1)],
    reader: [pillar(0.26, 1.4)],
    door_row: [block(-INSIDE.section / 2, INSIDE.section / 2, HALF - 0.4, HALF, 2.5), block(-INSIDE.section / 2, INSIDE.section / 2, -HALF, 0.4 - HALF, 2.5)],
    kitchen_units: [block(-1.28, 1.28, -0.35, 0.3, 2.1)],
    fridge: [block(-0.36, 0.36, -0.33, 0.34, 1.85)],
    cupboard: [block(-0.4, 0.4, -0.26, 0.25, 2.1)],
    tea_table: [pillar(0.36, 0.75)],
    model_table: [block(-TABLE.long / 2, TABLE.long / 2, -TABLE.wide / 2, TABLE.wide / 2, TABLE.high)],
  }),
  ...stating(STAFF_MODELS, airy("conductor", "conductor_arm", "conductor_cap")),
} satisfies Recipes;
