import { HOUSE_DEPTH } from "./houseRow.ts";
import { FRONT, LANE_Y } from "./levels.ts";
import { LOOKOUT, telescopeOn } from "./lookout.ts";
import type { Building, Quad } from "./plan.ts";
import { THEME } from "./theme.ts";
import type { TownPlan } from "./townPlan.ts";
import { THE_GRAVE } from "../underneath/stone/grave.ts";

export const CHURCHYARD = 19;
const GATE_WIDTH = 2.4;
const TOWN_HALL_DEPTH = 7.8;
const BED = { halfWidth: 0.78, from: 0.2, to: 2.3 } as const;
const EARTH = BED.halfWidth / 2;
const GRAVES = [[0.07, 1.1, 0.08, 0.05, 1], [0.2, 1.2, -0.1, -0.03, 0.85], [0.36, 1, 0.05, 0.02, 1.1], [0.51, 1.15, -0.05, -0.08, 0.9], [0.12, 2.9, 0.12, -0.04, 1.05], [0.28, 2.7, -0.08, 0.07, 0.95]] as const;
const FLOWERS = [[0.09, 1.5], [0.38, 1.5], [0.63, 1.5], [0.27, 3.1], [0.14, 3.35]] as const;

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
  town.lawns.push(lawn);
  const at = (share: number) => lawn.x0 + (lawn.x1 - lawn.x0) * share;
  town.fence([lawn.x0, lawn.z0], [lawn.x0, south]);
  town.fence([lawn.x0, south], [lawn.x1, south]);
  town.fence([lawn.x1 + GATE_WIDTH, south], [east, south]);
  town.fence([east, upperNorth - TOWN_HALL_DEPTH], [east, northGate]);
  town.fence([church.x + church.d, northGate], [east, northGate]);
  town.fence([wo - FRONT, upperNorth - HOUSE_DEPTH], [wo - FRONT, northGate]);
  town.put("oak_b", lawn.x1 - 2.2, (lawn.z0 + south) / 2, 0.7, 0.9);
  town.put("birch_gold", east - 1, wall - 4.4, 2, 0.85);
  for (const [share, out, turn, roll, scale] of GRAVES) town.put("headstone", at(share), lawn.z0 + out, turn, scale, { roll });
  const [share, out] = GRAVES[THE_GRAVE];
  const bed: Quad = { x0: at(share) - BED.halfWidth, x1: at(share) + BED.halfWidth, z0: lawn.z0 + out + BED.from, z1: lawn.z0 + out + BED.to };
  town.surfaces.rect(bed, LANE_Y + 0.006, "gravel", THEME.soil);
  const [left, right, head, feet] = [bed.x0 + EARTH, bed.x1 - EARTH, bed.z0 + EARTH, bed.z1 - EARTH];
  town.paths.push({ points: [[left, head], [right, head], [right, feet], [left, feet], [left, head]], width: EARTH * 2 });
  for (const [i, [share, out]] of FLOWERS.entries()) town.put(i % 2 ? "tulips_b" : "salvia", at(share), lawn.z0 + out, i);
  town.put("bench", at(0.5), south - 0.75, Math.PI);
  for (const side of [-1, 1]) town.plant(at(0.5) + side * 1.75, south - 0.7, 0, 0.6);
  town.put("bench", east - 0.7, (wall + south) / 2 + 0.6, -Math.PI / 2);
  town.lamp(lawn.x1 + GATE_WIDTH + 0.3, south + 0.35);
  town.lamp(wo - 0.35, northGate + 4.4, Math.PI / 2);
}
