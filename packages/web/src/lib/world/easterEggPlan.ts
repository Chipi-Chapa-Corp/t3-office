import type { Gardener } from "./gardener.ts";
import { WALK_WIDTH } from "./levels.ts";
import { MARKET_WIDTH } from "./marketSquare.ts";
import type { ParkLayout, Spot } from "./parkLayout.ts";
import type { Shop } from "./shopPlan.ts";
import type { TownPlan } from "./townPlan.ts";

export const SHOP_EASTER_EGGS: Readonly<Partial<Record<Shop["trade"], string>>> = {
  PHARMACY: "matrix_pills",
  ANTIQUES: "pulp_briefcase",
  HOTEL: "twin_peaks_shrine",
  CAFÉ: "this_is_fine_dog",
  BOOKS: "sorting_hat_stand",
  DELI: "stonks_board",
  RECORDS: "twin_peaks_log",
  GUITARS: "deadlock_trooper",
  ARCADE: "doge_shrine",
  TOYS: "doge_shrine",
};

const SEARCHED = 3600;
const SPREAD = 0.6;
const APART = 8;
const MOWN_AROUND = 0.8;
const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));

export function layTownEasterEggs(town: TownPlan): void {
  const { wi, no, upperSouth } = town.lines;
  const x0 = wi + WALK_WIDTH;
  const x1 = wi + MARKET_WIDTH;
  const z0 = upperSouth;
  const z1 = no - WALK_WIDTH;

  town.put("skid_marks", x1 - 13.1, z0 + 2.6, Math.PI * 1.14);
  town.glows.push({ x: x1 - 13.1, z: z0 + 2.6, radius: 4.5, color: 0x5beeff, strength: 0.7 });

  town.put("tardis", x0 + 4.3, z1 - 4.6, 0.25);
  town.glows.push({ x: x0 + 4.3, z: z1 - 4.6, radius: 4.2, color: 0x7acbff, strength: 0.7 });

  town.put("twin_peaks_sign", x0 + 3.4, z0 + 9.4, 0.32);
  town.put("platform_934", x1 - 11.4, z1 - 3.6, 0);
  town.put("deadlock_urn", x0 + 9.2, z1 - 6.8, 0.2);
  town.glows.push({ x: x0 + 9.2, z: z1 - 6.8, radius: 4.2, color: 0x3ef2e6, strength: 0.75 });

  town.put("companion_cube", x1 - 9.4, z1 - 6.7, -0.4);
  town.put("change_my_mind_desk", x0 + 14.3, z1 - 3.4, 0);
  town.put("red_balloon_grate", x0 + 0.7, z1 - 7.2, Math.PI / 2);
  town.put("payphone", x0 + 16.2, z1 - 0.9, Math.PI);
  town.put("payphone", x0 + 0.8, z0 + 14.2, Math.PI / 2);
}

export function layParkEasterEggs(gardener: Gardener, park: ParkLayout): void {
  const { orchard, meadow, crossing, southWalk, lookout } = park;
  const [mx, mz] = [(meadow.x0 + meadow.x1) / 2, (meadow.z0 + meadow.z1) / 2];
  const hidden: Spot[] = [];
  const put = (asset: string, x: number, z: number, rotY: number, radius: number) => {
    gardener.put(asset, x, z, rotY);
    gardener.keep(x, z, radius);
    hidden.push([x, z]);
    const mown = radius * MOWN_AROUND;
    gardener.bare.push({ x0: x - mown, x1: x + mown, z0: z - mown, z1: z + mown });
  };
  const putNear = (asset: string, x: number, z: number, rotY: number, radius: number) => {
    const spot = Array.from({ length: SEARCHED }, (_, i) => ({ x: x + Math.sqrt(i) * SPREAD * Math.cos(i * GOLDEN_ANGLE), z: z + Math.sqrt(i) * SPREAD * Math.sin(i * GOLDEN_ANGLE) })).find((each) => gardener.isFree(each.x, each.z, radius) && hidden.every(([hx, hz]) => Math.hypot(hx - each.x, hz - each.z) > APART));
    if (spot) put(asset, spot.x, spot.z, rotY, radius);
  };
  put("forrest_gump_case", crossing.x - 1.35, southWalk + 1.05, Math.PI - 0.2, 0.45);
  put("sad_keanu_snack", lookout.x - 0.55, lookout.z + 0.7, Math.PI - 0.15, 0.4);
  putNear("dark_souls_bonfire", orchard[0] - 2.6, orchard[1] - 0.4, 0.4, 0.85);
  putNear("monolith_2001", mx + 1.2, mz - 2.8, 0.3, 0.9);
  putNear("shrek_outhouse", meadow.x1 - 2.6, meadow.z0 + 3.4, -0.4, 1.1);
  putNear("valheim_portal", mx - 2.4, mz - 3.6, 0.25, 1.35);
  putNear("valheim_runestone", orchard[0] - 0.8, orchard[1] - 2.5, 0.15, 0.75);
  putNear("payphone", meadow.x0 + 1.4, meadow.z1 - 1.6, 0.6, 0.6);
  putNear("payphone", meadow.x1 - 1.6, mz + 1.2, -1.2, 0.6);
  putNear("payphone", lookout.x + 3.4, lookout.z - 1.6, -0.5, 0.6);
}
