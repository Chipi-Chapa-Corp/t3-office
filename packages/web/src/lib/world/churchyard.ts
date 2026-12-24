import { HOUSE_DEPTH } from "./houseRow.ts";
import { FRONT, LANE_Y } from "./levels.ts";
import { LOOKOUT, telescopeOn } from "./lookout.ts";
import type { Building, Quad } from "./plan.ts";
import { THEME } from "./theme.ts";
import type { TownPlan } from "./townPlan.ts";

export const CHURCHYARD = 19;
const GATE_WIDTH = 2.4;
const TOWN_HALL_DEPTH = 7.8;

export function layChurchyard(town: TownPlan, church: Building): void {
  const { wo, wi, upperNorth, northGate } = town.lines;
  const wall = church.z + church.w / 2 + LOOKOUT.width;
  const foot = church.x + LOOKOUT.length;
  const [west, east, south] = [wi + FRONT + 0.4, wi + CHURCHYARD - 0.2, upperNorth - 0.2];
  const lawn: Quad = { x0: west, x1: foot - 0.4, z0: wall + 0.5, z1: south };
  town.climbs.push(church);
  const telescope = telescopeOn(church);
  town.put("telescope", telescope.x, telescope.z, telescope.rotY);
  town.surfaces.rect(lawn, LANE_Y, "lawn", THEME.lawn);
  town.fence([lawn.x0, lawn.z0], [lawn.x0, south]);
  town.fence([lawn.x0, south], [lawn.x1, south]);
  town.fence([lawn.x1 + GATE_WIDTH, south], [east, south]);
  town.fence([east, upperNorth - TOWN_HALL_DEPTH], [east, northGate]);
  town.fence([church.x + church.d, northGate], [east, northGate]);
  town.fence([wo - FRONT, upperNorth - HOUSE_DEPTH], [wo - FRONT, northGate]);
  town.put("oak_b", lawn.x1 - 2.2, (lawn.z0 + south) / 2, 0.7, 0.9);
  town.put("birch_gold", east - 1, wall - 4.4, 2, 0.85);
  for (const [i, share] of [0.12, 0.3, 0.48].entries()) town.put(i % 2 ? "tulips_b" : "lavender", lawn.x0 + (lawn.x1 - lawn.x0) * share, lawn.z0 + 0.5, i);
  for (const share of [0.2, 0.42]) town.put("topiary", lawn.x0 + (lawn.x1 - lawn.x0) * share, south - 1.1, share);
  town.put("bench", east - 0.7, (wall + south) / 2 + 0.6, -Math.PI / 2);
  town.lamp(lawn.x1 + GATE_WIDTH + 0.3, south + 0.35);
  town.lamp(wo - 0.35, northGate + 4.4, Math.PI / 2);
}
