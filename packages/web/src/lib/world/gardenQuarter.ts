import { HOUSE_DEPTH } from "./houseRow.ts";
import { FRONT, WALK_WIDTH } from "./levels.ts";
import type { Quad } from "./plan.ts";
import { layRental, plotRental } from "./rentalPlot.ts";
import { around, type TownPlan } from "./townPlan.ts";

const CORNER = HOUSE_DEPTH + 0.1;
const GREEN_WIDTH = 34;
const PAVEMENT = 2.6;
const MEWS = { from: 19.6, to: 23.8 } as const;

export function layGardenQuarter(town: TownPlan): void {
  const { wo, wi, so, cityEnd, gardenSouth, westStreetWest, roadEnd } = town.lines;
  const front = so + FRONT;
  const x0 = wi + 30;
  const x1 = x0 + GREEN_WIDTH;
  const { yard, lane } = plotRental(town.lines);
  const asphalt = [yard, lane];
  const green: Quad = { x0: x0 + PAVEMENT, x1: x1 - PAVEMENT, z0: so + WALK_WIDTH + 0.4, z1: gardenSouth - PAVEMENT };
  for (const quad of around({ x0: wi + WALK_WIDTH, x1: cityEnd, z0: so + WALK_WIDTH, z1: Math.min(gardenSouth + 30, roadEnd) }, green)) town.block(quad, asphalt);
  town.block({ x0: westStreetWest - 40, x1: wo - WALK_WIDTH, z0: so + WALK_WIDTH, z1: Math.min(gardenSouth + 30, roadEnd) });

  town.row([x0, front], [wi + FRONT, front], ["painted", "terrace", "boulevard", "canal:BAKERY"]);
  town.row([cityEnd, front], [x1, front], ["terrace", "gap", "painted", "timber", "canal"]);
  town.row([wo - FRONT, front], [westStreetWest, front], ["terrace:CAFÉ", "canal", "painted", "gap", "terrace", "timber", "loft", "gap"]);
  town.row([westStreetWest, front], [westStreetWest - 22, front], ["painted", "gap", "terrace", "timber"]);
  const [mewsNorth, mewsSouth] = [so + MEWS.from, so + MEWS.to];
  const pavement = [
    ...town.row([x0, mewsNorth], [x0, front + CORNER], ["canal", "terrace"]),
    ...town.row([x0, gardenSouth], [x0, mewsSouth], ["painted", "terrace"]),
    ...town.row([x1, front + CORNER], [x1, gardenSouth], ["terrace", "canal", "terrace", "painted"]),
    ...town.row([x1, gardenSouth], [x0, gardenSouth], ["terrace", "painted", "timber", "canal", "terrace"]),
  ];
  town.furnish(pavement, 0.7, ["lamp", "planter"]);
  town.row([wo - FRONT, gardenSouth], [wo - FRONT, front + CORNER], ["timber", "terrace", "gap", "painted", "canal"]);
  town.row([wi + FRONT, front + CORNER], [wi + FRONT, mewsNorth], ["canal", "timber"]);
  town.row([wi + FRONT, mewsSouth], [wi + FRONT, gardenSouth], ["terrace"]);
  town.row([x0 - CORNER, mewsSouth], [wi + FRONT + CORNER, mewsSouth], ["timber", "terrace", "gap"]);
  town.fence([wi + FRONT + CORNER, mewsNorth], [x0 - CORNER, mewsNorth]);

  town.courtyard({ x0: x1 + CORNER + 1.2, x1: cityEnd, z0: front + CORNER + 1.2, z1: gardenSouth }, 4, asphalt);
  layRental(town);
  town.courtyard({ x0: westStreetWest, x1: wo - FRONT - CORNER - 1.2, z0: front + CORNER + 1.2, z1: so + 21 }, 7);

  const mews = (mewsNorth + mewsSouth) / 2;
  town.lane([[wi + WALK_WIDTH, mews], [x0 + PAVEMENT, mews]], 2.6);
  town.lamp(wi + 11, mewsNorth + 0.7);
  town.lamp(wi + 22, mewsNorth + 0.7);
  town.put("bench", wi + 16, mewsNorth + 0.6);
  for (const side of [wi + 5, x0 - 3.4]) {
    town.put("ivy", side, mewsNorth + 0.02, 0);
    town.put("ivy", side + 1.2, mewsSouth - 0.02, Math.PI, [1.1, 0.85, 1]);
  }
  town.overhead("string_lights", [wi + 14, mewsNorth], [wi + 14, mewsSouth]);
  for (const [i, dx] of [9, 14.5, 20].entries()) town.put(i % 2 ? "cherry" : "birch", wi + dx, mewsNorth - 2, i, 0.8);

  layGreen(town, green);
}

function layGreen(town: TownPlan, green: Quad): void {
  const [x, z] = [(green.x0 + green.x1) / 2, (green.z0 + green.z1) / 2];
  const [reachX, reachZ] = [(green.x1 - green.x0) / 2 - 3.4, (green.z1 - green.z0) / 2 - 3.6];
  const loop = Array.from({ length: 33 }, (_, i) => {
    const a = (i / 32) * Math.PI * 2;
    return [x + Math.sin(a) * reachX, z - Math.cos(a) * reachZ] as const;
  });
  town.path(loop, 1.5);
  town.path([[x, green.z0], [x, z - reachZ]], 1.8);
  town.path([[green.x0, z + 3], [x - reachX * 0.96, z + 2.6]], 1.5);
  for (const [asset, dx, dz, scale] of [["oak_b", -4.6, -1.4, 1.2], ["maple", -1.6, 3, 1], ["birch", 4.2, 2.6, 0.95], ["birch", 5.8, 1, 0.85], ["birch_gold", 5.6, 3.6, 0.8]] as const) town.put(asset, x + dx, z + dz, dx * 2, scale);
  for (const side of [-1, 1]) {
    for (const [i, dz] of [-9.6, -3.4, 9.4].entries()) town.put(i === 1 ? "cherry" : "oak_a", x + side * (reachX + 1.9), z + dz, dz, 0.86);
    town.put("bench", x + side * (reachX - 1.4), z - 2.4, (side * Math.PI) / 2 + Math.PI);
    town.lamp(x + side * 2.6, green.z0 + 1.4);
  }
  town.put("bench", x - 3, z + reachZ - 1.5, 0);
  town.put("picnic_table", x + 1.6, z - 3.4, 0.3);
  town.lamp(x + 4, z + reachZ + 1.6);
}
