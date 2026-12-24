import { CHURCHYARD } from "./churchyard.ts";
import { HOUSE_DEPTH } from "./houseRow.ts";
import { layHighStreet } from "./highStreet.ts";
import { FRONT, HIGH_FRONT, LANE_Y, WALK_WIDTH } from "./levels.ts";
import { MARKET_WIDTH } from "./marketSquare.ts";
import type { Quad } from "./plan.ts";
import { THEME } from "./theme.ts";
import type { Spot, TownPlan } from "./townPlan.ts";

const CORNER = HOUSE_DEPTH + 0.1;
const LANE_WIDTH = 3.4;
const UPPER_STREET = 6.4;
const RISE = 0.24;
const RISING_LENGTH = 34;
const GREEN = 13;
const SAND = 0xe3cd9f;
const RESIDENTS = ["car_escargot", "car_bambino", "car_quatrelle", "car_cooper"] as const;

export function layOldTown(town: TownPlan): void {
  const { wo, wi, no, cityEnd, eastEdge, upperNorth, upperSouth, westStreetEast, westStreetWest } = town.lines;
  const high = no - HIGH_FRONT;
  const start = wi + MARKET_WIDTH + 0.35 + CORNER;
  const lane = start + (cityEnd - start) * 0.42;
  const green: Quad = { x0: lane, x1: lane + LANE_WIDTH + GREEN, z0: upperSouth, z1: high - CORNER };
  town.block({ x0: wi + WALK_WIDTH, x1: cityEnd, z0: no - 66, z1: no - WALK_WIDTH });
  town.block({ x0: westStreetWest - 40, x1: wo - WALK_WIDTH, z0: no - 66, z1: no - WALK_WIDTH });

  const shops = [
    ...town.row([start, high], [lane, high], ["cinema", "loft:GUITARS", "boulevard:BOOKS", "terrace:RECORDS"]),
    ...town.row([lane + LANE_WIDTH, high], [eastEdge, high], ["deco:BICYCLES", "terrace:DELI", "gap", "painted:TOYS", "boulevard:PHARMACY", "canal:ANTIQUES", "timber:PIZZA"]),
    ...town.row([westStreetEast, high], [wo - FRONT, high], ["loft:ARCADE", "terrace:BARBER", "canal", "gap", "painted:RAMEN", "boulevard:HOTEL", "timber:FLOWERS", "terrace:BAKERY"]),
  ];
  layHighStreet(town, [lane, lane + LANE_WIDTH]);
  town.furnish(shops, 0.75, ["planter", null]);
  town.row([eastEdge, high], [cityEnd, high], ["terrace", "canal"]);
  town.row([westStreetWest - 22, high], [westStreetWest, high], ["terrace", "gap", "loft", "canal"]);

  const bend = start + 2;
  const knee = Math.min(bend + RISING_LENGTH, cityEnd);
  const risen = (x: number) => Math.min(Math.max(0, x - bend), RISING_LENGTH) * RISE;
  const north = (x: number): Spot => [x, upperNorth - risen(x)];
  const south = (x: number): Spot => [x, upperSouth - risen(x)];
  const middle = (x: number): Spot => [x, (upperNorth + upperSouth) / 2 - risen(x)];
  town.row([wi + CHURCHYARD, upperNorth], [bend - 1.6, upperNorth], ["civic", "deco:RECORDS"]);
  const upper = [
    ...town.row(north(bend), north(knee), ["painted", "timber", "gap", "terrace", "canal", "painted", "gap"]),
    ...town.row(north(knee), north(cityEnd), ["terrace", "timber", "gap", "canal", "painted"]),
  ];
  const lower = town.row(south(green.x0), south(start), ["terrace", "canal", "timber"]);
  town.row(south(cityEnd), south(Math.max(knee, green.x1)), ["painted", "gap", "terrace", "canal"]);
  town.row(south(Math.max(knee, green.x1) - 1), south(green.x1), ["timber", "canal"]);
  const sunny = town.row([wo - FRONT, upperSouth], [westStreetEast, upperSouth], ["canal", "painted", "gap", "terrace", "timber", "terrace", "gap"]);
  const shady = town.row([westStreetWest, upperNorth], [wo - FRONT, upperNorth], ["timber", "gap", "terrace", "painted", "canal", "gap", "terrace", "loft"]);
  town.row([wo - FRONT, high - CORNER], [wo - FRONT, upperSouth + CORNER], ["canal:FLOWERS"]);
  town.row([westStreetEast, upperSouth + CORNER], [westStreetEast, high - CORNER], ["timber"]);
  town.row([westStreetWest, high - CORNER], [westStreetWest, upperNorth], ["terrace", "gap", "canal", "painted"]);
  for (const x of [green.x0, green.x1]) town.fence([x, high - CORNER], [x, south(x)[1] + CORNER + 0.2]);

  town.courtyard({ x0: start + 1, x1: lane - 1.4, z0: upperSouth + CORNER - 1, z1: high - CORNER - 1.6 }, 2);
  town.courtyard({ x0: green.x1 + 1.4, x1: cityEnd, z0: upperSouth + CORNER - risen(green.x1) + 1.6, z1: high - CORNER - 1.6 }, 4);
  town.courtyard({ x0: westStreetEast + CORNER + 1, x1: wo - FRONT - CORNER - 1, z0: upperSouth + CORNER + 1.2, z1: high - CORNER - 1.2 }, 4);

  const road = UPPER_STREET - 2.8;
  town.lane([[(westStreetEast + westStreetWest) / 2, middle(0)[1]], [wo - WALK_WIDTH, middle(0)[1]]], road);
  town.lane([[wi + WALK_WIDTH, middle(0)[1]], middle(bend - 4), middle(bend), middle(bend + 4), middle(knee), middle(cityEnd)], road);
  town.lane([[lane + LANE_WIDTH / 2, no - WALK_WIDTH], [lane + LANE_WIDTH / 2, high - CORNER], [lane + LANE_WIDTH / 2 + 1, middle(lane)[1] + road / 2]], LANE_WIDTH - 0.8);
  town.barriers.push(...town.bollards(north(eastEdge), south(eastEdge)), ...town.bollards([lane, high], [lane + LANE_WIDTH, high]).filter((_, i) => i % 2 === 1));

  town.furnish(upper, 0.85, ["lamp", "planter", "bench"]);
  town.furnish(lower, 0.85, ["planter", "lamp"]);
  town.furnish(shady, 1.05, ["cherry", "lamp", "bench"]);
  town.furnish(sunny, 0.85, ["lamp", "planter"]);
  for (let i = 0, x = green.x1 + 4; x < eastEdge - 3; i += 1, x += 6.2) town.park(RESIDENTS[i % RESIDENTS.length]!, x, middle(x)[1] + 1.6, Math.PI / 2);
  for (let i = 0, x = bend + 5; x < cityEnd; i += 1, x += 6.4) town.overhead(i % 2 ? "string_lights" : "bunting", north(x), south(x));
  for (let i = 0, x = westStreetEast + 5; x < wo - 4; i += 1, x += 8.2) town.overhead(i % 3 === 1 ? "laundry" : "string_lights", [x, upperNorth], [x, upperSouth]);

  for (const back of [1.7, 4.6]) {
    town.put("ivy", lane + 0.02, high - back, Math.PI / 2, [1, 0.8 + back * 0.06, 1]);
    town.put("ivy", lane + LANE_WIDTH - 0.02, high - 6.4 + back, -Math.PI / 2, [0.9, 1.1 - back * 0.05, 1]);
  }
  const [x, z] = [(lane + LANE_WIDTH + green.x1) / 2, (green.z0 + green.z1) / 2 - 1];
  town.put("oak_b", x, z, 1, 1.15);
  for (const [dx, dz] of [[0, -2.7], [-2.7, 0], [2.7, 0], [0, 2.7]] as const) town.put("bench", x + dx, z + dz, Math.atan2(dx, dz));
  for (const [asset, dx, dz, scale] of [["birch", 4.4, 5, 0.9], ["cherry", -4, 5.4, 0.85], ["birch_gold", 5.2, 0.6, 0.85]] as const) town.put(asset, x + dx, z + dz, dx, scale);
  town.lamp(lane + LANE_WIDTH + 0.6, z + 3.6);
  town.parkBikes("green", lane + LANE_WIDTH + 1.6, z - 4.4, Math.PI / 2);
  town.put("poster_column", lane + LANE_WIDTH + 1.2, z + 5.6, 0.3);
  const court: Quad = { x0: x - 2.4, x1: x + 3.4, z0: z - 5.2, z1: z - 3.5 };
  town.surfaces.rect(court, LANE_Y, "flat", SAND);
  town.put("boule_rack", court.x0 - 0.2, (court.z0 + court.z1) / 2, Math.PI / 2);
  town.surfaces.rect({ x0: x - 5.6, x1: x + 5.9, z0: z + 3.5, z1: green.z1 - 0.3 }, LANE_Y, "lawn", THEME.lawn);
  for (const [i, dx] of [-2.4, -1.4, 0, 1.2, 2.4].entries()) town.put(i % 2 ? "tulips_a" : "lavender", x + dx, z + 4.4, dx);
  town.put("bike_shed", green.x1 - 0.95, south(green.x1)[1] + 4.6, -Math.PI / 2);
  town.put("litter_bin", x - 1.4, z + 2.8);
}
