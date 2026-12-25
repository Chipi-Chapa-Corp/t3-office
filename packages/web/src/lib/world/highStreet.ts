import type { Trade } from "./houseRow.ts";
import { HIGH_FRONT, ROAD_Y, WALK_WIDTH } from "./levels.ts";
import { toWorldSpot } from "./plan.ts";
import type { Shop } from "./shopPlan.ts";
import type { TownPlan } from "./townPlan.ts";

const OUTSIDE: Readonly<Record<Exclude<Trade, "BICYCLES">, string>> = {
  BAKERY: "cafe_set",
  BOOKS: "book_box",
  RAMEN: "cafe_set",
  CAFÉ: "cafe_set",
  RECORDS: "pavement_menu",
  FLOWERS: "flower_buckets",
  PIZZA: "cafe_set",
  HOTEL: "planter",
  DELI: "fruit_crates",
  BARBER: "bench",
  "TEA HOUSE": "cafe_set",
  TOYS: "pavement_menu",
  PHARMACY: "bench",
  GELATO: "cafe_set",
  GUITARS: "pavement_menu",
  ARCADE: "pavement_menu",
  ANTIQUES: "bench",
  POTTERY: "bench",
  "CAR RENTAL": "pavement_menu",
  PETS: "pavement_menu",
  BOWLING: "bench",
  "THE LANTERN": "bench",
  LAUNDRY: "bench",
  LIBRARY: "book_box",
};
const RACK_ROOM = 1.5;
const RIDDEN_TO: ReadonlySet<Shop["trade"]> = new Set(["PIZZA", "RAMEN", "ARCADE", "GUITARS", "CINEMA"]);
const MOPEDS = [0xa9cdb8, 0xe98b7e, 0xf2e3c2, 0x7fa7c4, 0xd9a13a] as const;
const LAMP_STEP = 8.8;
const KERB = HIGH_FRONT - 0.6;
const CLEAR_OF_DOOR = 1.1;
const SLOT_ENDS = [-1.2, 2.4] as const;
const BUS_STOP = 27;

function setOut(town: TownPlan, shop: Shop, firstLamp: number): void {
  if (shop.trade === "CINEMA") return;
  if (shop.trade === "BICYCLES") {
    const spare = shop.building.w / 2 - RACK_ROOM;
    const between = Math.round((shop.x - firstLamp) / LAMP_STEP - 0.5) + 0.5;
    const x = Math.max(shop.x - spare, Math.min(shop.x + spare, firstLamp + between * LAMP_STEP));
    return town.parkBikes("high", x, shop.z + KERB - 0.3);
  }
  const asset = OUTSIDE[shop.trade];
  const side = shop.doorX > 0 ? -1 : 1;
  const across = ((side * shop.building.w) / 2 + shop.doorX + side * CLEAR_OF_DOOR) / 2;
  const { x, z } = toWorldSpot(shop, across, asset === "cafe_set" ? 1 : 0.75);
  if (asset === "planter") town.plant(x, z, shop.rotY, 0.7);
  else town.put(asset, x, z, shop.rotY);
}

function lineKerb(town: TownPlan, shops: readonly Shop[], x: number, z: number, i: number): void {
  const shop = shops.find((one) => Math.abs(one.x - x) < one.building.w / 2);
  if (shop?.trade === "BICYCLES") return;
  if (shop && RIDDEN_TO.has(shop.trade)) {
    for (const [k, dx] of [-1.1, 0, 1.1].entries()) if (k < 2 || i % 2 === 0) town.mopeds.push({ x: x + dx, z: z - 0.1, rotY: 0.75 + town.rnd() * 0.2, paint: town.pick(MOPEDS) });
    return;
  }
  town.put("bench", x, z, Math.PI);
  if (i % 2 === 0) town.put("litter_bin", x + 1.35, z);
  else town.plant(x + 1.9, z, 0, 0.7);
}

export function layHighStreet(town: TownPlan, lane: readonly [number, number]): void {
  const { wo, wi, no, ni, eastEdge, westStreetEast } = town.lines;
  const shops = town.shops.filter(({ z, rotY }) => rotY === 0 && z === no - HIGH_FRONT);
  const [westLamp, eastLamp] = [wo - 7, wi + 7.2];
  for (const shop of shops) setOut(town, shop, shop.x < wo ? westLamp : eastLamp);
  const kerbZ = no - HIGH_FRONT + KERB;
  const [first, last] = [Math.min(...shops.map(({ x }) => x)), eastEdge - 3];
  const isPavement = (x: number) => x > first && x < last && (x < wo ? x > westStreetEast + 1 && x < wo - WALK_WIDTH - 2 : x > lane[1] + 2 || x < lane[0] - 2);
  const slots = [
    ...Array.from({ length: 8 }, (_, i) => westLamp - LAMP_STEP * (i + 0.5)),
    ...Array.from({ length: 12 }, (_, i) => eastLamp + LAMP_STEP * (i + 0.5)),
  ].filter((x) => isPavement(x) && SLOT_ENDS.every((end) => town.groundAt(x + end, kerbZ) !== ROAD_Y) && shops.some((shop) => Math.abs(shop.x - x) < shop.building.w));
  for (const [i, x] of slots.entries()) lineKerb(town, shops, x, kerbZ, i);
  town.put("bus_stop", wi + BUS_STOP, ni + WALK_WIDTH / 2 + 0.1, Math.PI);
  town.put("litter_bin", wi + BUS_STOP + 2.9, ni + WALK_WIDTH / 2 + 0.3);
}
