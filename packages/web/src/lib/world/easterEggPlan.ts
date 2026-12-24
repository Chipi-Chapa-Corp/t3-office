import type { Gardener } from "./gardener.ts";
import { WALK_WIDTH } from "./levels.ts";
import { MARKET_WIDTH } from "./marketSquare.ts";
import type { ParkLayout } from "./parkLayout.ts";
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

export function layTownEasterEggs(town: TownPlan): void {
  const { wi, no, upperSouth } = town.lines;
  const x0 = wi + WALK_WIDTH;
  const x1 = wi + MARKET_WIDTH;
  const z0 = upperSouth;
  const z1 = no - WALK_WIDTH;

  town.put("delorean", x1 - 13.1, z0 + 2.6, Math.PI * 0.14);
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
  const placeIfFree = (asset: string, candidates: readonly (readonly [number, number, number])[], radius: number) => {
    for (const [x, z, rotY] of candidates) {
      if (!gardener.isFree(x, z, radius)) continue;
      gardener.put(asset, x, z, rotY);
      gardener.keep(x, z, radius);
      return { x, z };
    }
    return null;
  };

  placeIfFree(
    "dark_souls_bonfire",
    [
      [orchard[0] - 2.6, orchard[1] - 0.4, 0.4],
      [orchard[0] - 1.8, orchard[1] + 2.4, 0.4],
      [meadow.x0 + 2.8, (meadow.z0 + meadow.z1) / 2 + 2.5, 0.4],
    ],
    0.85,
  );

  const mx = (meadow.x0 + meadow.x1) / 2;
  const mz = (meadow.z0 + meadow.z1) / 2;
  placeIfFree(
    "monolith_2001",
    [
      [mx + 1.2, mz - 2.8, 0.3],
      [mx - 1.6, mz + 1.8, 0.3],
      [meadow.x1 - 3.6, mz, 0.3],
    ],
    0.9,
  );

  placeIfFree(
    "shrek_outhouse",
    [
      [meadow.x1 - 2.6, meadow.z0 + 3.4, -0.4],
      [meadow.x1 - 2.8, meadow.z1 - 3.2, -0.4],
      [orchard[0] + 3.2, orchard[1] - 1.2, -0.4],
    ],
    1.1,
  );

  placeIfFree(
    "valheim_portal",
    [
      [mx - 2.4, mz - 3.6, 0.25],
      [meadow.x0 + 3.2, meadow.z0 + 3.8, 0.25],
      [meadow.x1 - 3.6, meadow.z1 - 4.2, 0.25],
    ],
    1.35,
  );

  placeIfFree(
    "valheim_runestone",
    [
      [orchard[0] - 0.8, orchard[1] - 2.5, 0.15],
      [orchard[0] + 3.2, orchard[1] - 2.2, -0.2],
      [mx + 2.8, mz + 2.4, 0.2],
    ],
    0.75,
  );

  for (const corner of [
    [[meadow.x0 + 1.4, meadow.z1 - 1.6, 0.6], [meadow.x0 + 1.4, meadow.z0 + 1.8, 0.6]],
    [[meadow.x1 - 1.6, mz + 1.2, -1.2], [meadow.x1 - 1.4, meadow.z1 - 1.4, -1.2]],
    [[lookout.x + 3.4, lookout.z - 1.6, -0.5], [lookout.x - 3.4, lookout.z - 1.6, 0.5]],
  ] as const) placeIfFree("payphone", corner, 0.6);

  placeIfFree(
    "forrest_gump_case",
    [
      [crossing.x - 1.35, southWalk + 1.05, Math.PI - 0.2],
      [crossing.x + 2.35, southWalk + 1.05, Math.PI + 0.2],
    ],
    0.45,
  );

  placeIfFree(
    "sad_keanu_snack",
    [
      [lookout.x + 2.25, lookout.z + 0.55, Math.PI + 0.15],
      [lookout.x - 0.55, lookout.z + 0.7, Math.PI - 0.15],
    ],
    0.4,
  );
}
