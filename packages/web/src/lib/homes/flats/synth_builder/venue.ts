import type { Venue } from "../../../venues/venue.ts";
import { moveIn } from "../../fittings/fitting.ts";
import { shapeSynthBuilder, synthBuilder } from "../../homes/synthBuilder.ts";
import { letSunIn } from "../../sunlight.ts";
import { flatAt } from "../index.ts";

const { windows } = flatAt("south_street_63", "2b");

export default {
  ...moveIn(synthBuilder()),
  letSunIn: (site, sun) => shapeSynthBuilder(windows).rooms.forEach((room) => letSunIn(site, windows, room, sun)),
} satisfies Venue;
