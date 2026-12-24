import type { Venue } from "../../../venues/venue.ts";
import { moveIn } from "../../fittings/fitting.ts";
import { shapeTramDriver, tramDriver } from "../../homes/tramDriver.ts";
import { letSunIn } from "../../sunlight.ts";
import { flatAt } from "../index.ts";

const { windows } = flatAt("south_street_63", "1b");

export default {
  ...moveIn(tramDriver(windows)),
  letSunIn: (site, sun) => shapeTramDriver(windows).rooms.forEach((room) => letSunIn(site, windows, room, sun)),
} satisfies Venue;
