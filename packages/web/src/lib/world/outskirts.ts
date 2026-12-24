import { designPlot } from "./houseRow.ts";
import type { Town } from "./town.ts";

export function layOutskirts(town: Town, centerZ: number): void {
  const { wo, wi, no, ni, si, so, cityEnd, eastEnd, squareWest, upperNorth, gardenSouth, westStreetWest } = town.lines;
  const { rnd, pick } = { rnd: town.rnd, pick: town.pick.bind(town) };
  const back = upperNorth - 13;
  town.skyline([wi + 6, back], [wi + 58, back], "tower");
  town.skyline([wi + 62, back - 9], [cityEnd - 8, back - 9], "tower");
  town.skyline([westStreetWest + 6, back], [wo - 6, back], "tower");
  town.skyline([westStreetWest - 14, si - 11], [westStreetWest - 14, ni + 11], "tower");
  town.skyline([cityEnd - 26, gardenSouth + 14], [wi + 8, gardenSouth + 14], "tower");
  town.skyline([wo - 14, so + 24], [westStreetWest, so + 24], "tower");
  for (const [i, depth] of [15, 31].entries()) {
    town.skyline([wi + 8 + i * 5, back - 9 - depth], [cityEnd - 26 - i * 18, back - 9 - depth], "far");
    town.skyline([westStreetWest - 20, back - depth], [wo - 5, back - depth], "far");
    for (const [from, to] of [[si - 3, ni + 3], [no - 3, no - 50]] as const) town.skyline([westStreetWest - 16 - depth, from], [westStreetWest - 16 - depth, to], "far");
    town.skyline([cityEnd - 34 - i * 12, gardenSouth + 16 + depth], [wi + 8, gardenSouth + 16 + depth], "far");
    town.skyline([wo - 10, so + 26 + depth], [squareWest - 40, so + 26 + depth], "far");
  }

  const meadow = cityEnd + 8;
  town.put("windmill", meadow + 24, upperNorth - 9, -0.7, 1.3);
  for (const [x, z, rotY] of [[8, no - 7, 0.1], [22, so + 8, Math.PI - 0.2], [36, no - 8, -0.15], [6, so + 9, Math.PI + 0.1]] as const) {
    const isNorth = z < centerZ;
    town.buildings.push({ ...designPlot(isNorth ? "painted" : "timber", rnd), x: meadow + x, z, rotY, w: 5.6, d: 5.6, floors: 2 });
    for (let k = -1; k <= 1; k += 1) town.put("fence", meadow + x + k * 3, z + (isNorth ? 3.4 : -3.4));
    town.put("oak_a", meadow + x + 4.6, z - 1.4, x, 0.95);
  }
  for (let k = 0; k < 7; k += 1) town.put("hay", meadow + 10 + rnd() * 34, (k % 2 ? no - 13 : so + 14) + rnd() * 6 - 3, rnd() * 6);
  for (let k = 0; k < 74; k += 1) {
    const isNorth = k % 2 === 0;
    const z = (isNorth ? no - 21 : so + 20) + (isNorth ? -1 : 1) * rnd() * 46;
    town.put(pick(["pine_a", "pine_a", "pine_b", "oak_b", "maple", "birch_gold", "poplar"]), meadow + 2 + rnd() * 88, z, rnd() * 6, 0.9 + rnd() * 0.5, { isShadowless: true });
  }
  for (let k = 0; k < 18; k += 1) town.put(pick(["pine_a", "oak_a", "pine_b"]), eastEnd - 34 + rnd() * 40, centerZ + (rnd() - 0.5) * (si - ni + 20), rnd() * 6, 1 + rnd() * 0.4, { isShadowless: true });
  for (const [x, y, z, rotY, scale] of [[meadow - 12, 15, no - 24, 0.4, 1.5], [meadow + 30, 19, no - 4, 1.2, 1.1], [wo - 34, 26, no - 9, 0.9, 1.2]] as const) town.put("balloon", x, z, rotY, scale, { y, isShadowless: true });
}
