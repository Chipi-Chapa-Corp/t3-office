import { layChurchyard } from "./churchyard.ts";
import { designPlot } from "./houseRow.ts";
import { FRONT } from "./levels.ts";
import type { TownPlan } from "./townPlan.ts";

const ROOM_FOR_TREE = 2.6;

function growWild(town: TownPlan, kinds: readonly string[], x: number, z: number, stretch: number): void {
  const [kind, rotY, scale] = [town.pick(kinds), town.rnd() * 6, stretch + town.rnd() * 0.5];
  if (town.placements.some((other) => Math.hypot(other.x - x, other.z - z) < ROOM_FOR_TREE)) return;
  town.put(kind, x, z, rotY, scale, { isShadowless: true });
}

export function layOutskirts(town: TownPlan, centerZ: number): void {
  const { wo, wi, no, ni, si, so, cityEnd, eastEnd, squareWest, upperNorth, gardenSouth, westStreetWest, quarters } = town.lines;
  const { rnd } = town;
  const back = upperNorth - 13;
  const endsHere = quarters.length === 0;
  town.landmark("gate", westStreetWest - 1.6, (no + ni) / 2, Math.PI / 2, 9.2, 3.6, 0xb98767);
  layChurchyard(town, town.landmark("church", wi + FRONT + 1.6, back + 1.2, -Math.PI / 2, 7, 13, 0xcfc5b3));
  if (endsHere) town.landmark("water_tower", wo - 5.8, gardenSouth + 6.4, 0, 5.6, 5.6, 0xa8674f);
  town.landmark("skybridge", westStreetWest - 3, (si + so) / 2, Math.PI / 2, 9.4, 2.8, 0x9c7a68);
  town.landmark("barn", cityEnd + 30, si - 9, 0, 8, 11, 0xa8473a);
  town.landmark("cathedral", (westStreetWest + wo) / 2, back, 0, 18, 30, 0xcfc5b3);
  town.landmark("opera", wi + 52, back - 2, 0, 24, 18, 0xd8d0c4);
  town.landmark("belfry", westStreetWest - 14, (ni + si) / 2, Math.PI / 2, 12, 10, 0x9c5a44);
  if (endsHere) town.landmark("minster", wi + 30, gardenSouth + 14, Math.PI, 17, 30, 0xa05a45);
  town.landmark("brewery", (westStreetWest + wo) / 2, so + 30, Math.PI, 18, 10, 0x8d5545);
  town.skyline([wi + 19, back], [wi + 58, back], 0);
  town.skyline([wi + 62, back - 9], [cityEnd - 8, back - 9], 0);
  town.skyline([westStreetWest + 6, back], [wo - 6, back], 0);
  town.skyline([westStreetWest - 14, si - 11], [westStreetWest - 14, ni + 11], 0);
  if (endsHere) town.skyline([cityEnd - 26, gardenSouth + 14], [wi + 8, gardenSouth + 14], 0);
  town.skyline([wo - 14, so + 24], [westStreetWest, so + 24], 0);
  for (const [i, depth] of [15, 31].entries()) {
    town.skyline([wi + 8 + i * 5, back - 9 - depth], [cityEnd - 26 - i * 18, back - 9 - depth], i + 1);
    town.skyline([westStreetWest - 20, back - depth], [wo - 5, back - depth], i + 1);
    for (const [from, to] of [[si - 3, ni + 3], [no - 3, no - 50]] as const) town.skyline([westStreetWest - 16 - depth, from], [westStreetWest - 16 - depth, to], i + 1);
    if (!endsHere) continue;
    town.skyline([cityEnd - 34 - i * 12, gardenSouth + 16 + depth], [wi + 8, gardenSouth + 16 + depth], i + 1);
    town.skyline([wo - 10, so + 26 + depth], [squareWest - 40, so + 26 + depth], i + 1);
  }

  const meadow = cityEnd + 8;
  town.put("windmill", meadow + 24, no - 11, -0.7, 1.7);
  for (const [x, z, rotY] of [[8, no - 7, 0.1], [12, so + 8, Math.PI - 0.2], [36, no - 8, -0.15], [48, so + 9, Math.PI + 0.1]] as const) {
    const isNorth = z < centerZ;
    town.buildings.push({ ...designPlot(isNorth ? "painted" : "timber", rnd), x: meadow + x, z, rotY, w: 5.6, d: 5.6, floors: 2 });
    for (let k = -1; k <= 1; k += 1) town.put("fence", meadow + x + k * 3, z + (isNorth ? 3.4 : -3.4));
    town.put("oak_a", meadow + x + 4.6, z - 1.4, x, 0.95);
  }
  for (let k = 0; k < 7; k += 1) town.put("hay", meadow + 10 + k * 5 + rnd() * 4, (k % 2 ? no - 18 : so + 18) + rnd() * 4 - 2, rnd() * 6);
  for (let k = 0; k < 74; k += 1) {
    const isNorth = k % 2 === 0;
    const z = (isNorth ? no - 21 : so + 20) + (isNorth ? -1 : 1) * rnd() * 46;
    growWild(town, ["pine_a", "pine_a", "pine_b", "oak_b", "maple", "birch_gold", "poplar"], meadow + 2 + rnd() * 88, z, 0.9);
  }
  for (let k = 0; k < 18; k += 1) growWild(town, ["pine_a", "oak_a", "pine_b"], eastEnd - 34 + rnd() * 40, ni + 2 + rnd() * (si - ni - 4), 0.95);
  for (const [x, y, z, rotY, scale] of [[meadow - 7, 10.5, no - 24, 0.4, 0.7], [meadow + 30, 15.7, no - 4, 1.2, 0.5], [wo - 34, 22.4, no - 9, 0.9, 0.56]] as const) {
    for (const asset of ["balloon_basket", "balloon_canopy"]) town.put(asset, x, z, rotY, scale, { y, isShadowless: true });
  }
}
