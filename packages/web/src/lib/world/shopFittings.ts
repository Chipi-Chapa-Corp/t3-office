import { furnishCinema, STAGE } from "./cinemaHall.ts";
import { SHOP_EASTER_EGGS } from "./easterEggPlan.ts";
import { bucketsOn } from "./florist/stands.ts";
import { cellCentre, DOOR, SHOP, type Shop } from "./shopPlan.ts";
import { type Placement, type Stance, toWorldSpot } from "./plan.ts";
import { seeded } from "./random.ts";
import { SEAT_POSES, type SeatPose } from "./seatPoses.ts";
import { TRADES } from "./trades.ts";
import { partsOf } from "../things/uses.ts";
import { venueOf } from "../venues/index.ts";

export interface Fitting {
  readonly placement: Placement;
  readonly isDeep: boolean;
}

const UNIT = 1.3;
const UNIT_DEPTH = 0.42;
const WINDOW_UNIT = 1.5;
const WINDOW_Z = -0.92;
const ROOM_BEFORE_THE_GLASS = 0.36;
const COUNTER = { width: 1.96, behind: 1.7 } as const;
const ISLAND = { width: 1.4, z: -2.8, aisle: 0.95 } as const;
const ROW_STARTS = { besideWindow: 1.35, besideDoor: 1.75 } as const;
const CORNER = 0.5;
const KEEPER = { behind: 0.74, aside: 0.7, out: 1.1 } as const;
const DEEP = -3.4;
const JUTS_OUT: Readonly<Partial<Record<string, number>>> = { flower_steps: 0.27 };
const PICTURES: Readonly<Partial<Record<Shop["trade"], string>>> = { FLOWERS: "botanical_print" };
const PICTURE_UP = 1.82;
const ON_THE_WALL = 0.002;
export const BLIND = { asset: "paper_blind", behind: 0.07, z: SHOP.front - 0.07, top: SHOP.height - SHOP.floor - 0.12, gap: 0.12, long: 2.35 } as const;

const posesOn: Readonly<Partial<Record<string, readonly SeatPose[]>>> = SEAT_POSES;
const isUsedFromTheStreet = (asset: string): boolean => (posesOn[asset] ?? []).some(({ at: [, , ahead] }) => WINDOW_Z + ahead > SHOP.front - ROOM_BEFORE_THE_GLASS);
const juttingOut = (trade: Shop["trade"]): number => Math.max(0, ...TRADES[trade].side.map((asset) => JUTS_OUT[asset] ?? 0));

export function furnishShop(shop: Shop): Fitting[] {
  const { building, trade, halfWidth, cells, bay, door, doorX, back, lampStep, decor } = shop;
  const stock = TRADES[trade];
  const rnd = seeded(building.seed + 31);
  const start = Math.floor(rnd() * 6);
  const pick = (list: readonly string[], i: number) => list[(i + start) % list.length]!;
  const fittings: Fitting[] = [];
  const stand = (asset: string, x: number, z: number, turn = 0, stretch = 1, up = 0) => {
    const placement = { asset, ...toWorldSpot(shop, x, z), y: shop.y + up, rotY: shop.rotY + turn, scale: [stretch, 1, 1], tint: decor.paint, isShadowless: true } as const;
    const nth = fittings.filter((fitting) => fitting.placement.asset === asset).length;
    for (const piece of [placement, ...partsOf(placement), ...bucketsOn(placement, nth)]) fittings.push({ placement: piece, isDeep: z < DEEP });
  };

  const farSide = doorX < 0 ? 1 : -1;
  const hideEasterEgg = () => {
    const easterEgg = SHOP_EASTER_EGGS[trade];
    if (easterEgg) stand(easterEgg, -farSide * Math.max(0.35, halfWidth - 0.44), SHOP.front - 1.05, (farSide * Math.PI) / 2);
  };

  stand("shop_bell", doorX, SHOP.front - 0.02, 0, 1, DOOR.leaf + 0.16);
  if (venueOf(trade)) {
    for (let cell = 0; cell < cells; cell += 1) stand(BLIND.asset, cellCentre(shop, cell), BLIND.z, 0, bay - BLIND.gap, BLIND.top);
    hideEasterEgg();
    return fittings;
  }
  stand("wall_trim", 0, back + ON_THE_WALL, 0, halfWidth * 2);
  for (const side of [-1, 1]) stand("wall_trim", side * (halfWidth - ON_THE_WALL), (SHOP.front + back) / 2, (-side * Math.PI) / 2, SHOP.front - back);
  const ceiling = SHOP.height - SHOP.floor;
  const unlit = back + (trade === "CINEMA" ? STAGE : 0);
  for (let cell = 0; cell < cells; cell += 1) for (let z = SHOP.front - lampStep[1] / 2; z > unlit; z -= lampStep[1]) stand(pick(stock.hang, cell), cellCentre(shop, cell), z, 0, 1, ceiling);
  if (trade === "CINEMA") {
    furnishCinema(shop, stand);
    return fittings;
  }

  const units = Math.floor((halfWidth * 2) / UNIT);
  const step = (halfWidth * 2) / units;
  for (let i = 0; i < units; i += 1) stand(pick(stock.back, i), -halfWidth + (i + 0.5) * step, back + 0.22, 0, step / UNIT);

  let hung = 0;
  for (const side of [-1, 1]) {
    const isByDoor = door === (side < 0 ? 0 : cells - 1);
    const count = Math.floor((-back - CORNER - ROW_STARTS[isByDoor ? "besideDoor" : "besideWindow"]) / UNIT);
    for (let i = 0; i < count; i += 1, hung += 1) stand(pick(stock.side, hung), side * (halfWidth - UNIT_DEPTH / 2), back + CORNER + (i + 0.5) * UNIT, (-side * Math.PI) / 2);
  }

  for (let cell = 0; cell < cells; cell += 1) if (cell !== door) {
    const asset = pick(stock.window, cell);
    stand(asset, cellCentre(shop, cell), WINDOW_Z, isUsedFromTheStreet(asset) ? Math.PI : 0, Math.min(1.2, (bay - 0.25) / WINDOW_UNIT));
  }

  const picture = PICTURES[trade];
  if (picture) stand(picture, farSide * (halfWidth - ON_THE_WALL), back + CORNER + 1.5 * UNIT, (-farSide * Math.PI) / 2, 1, PICTURE_UP);

  const free = halfWidth - UNIT_DEPTH;
  const clear = juttingOut(trade);
  const counters = Math.min(stock.counter.length, Math.floor((free * 2 - ISLAND.aisle) / COUNTER.width));
  for (let i = 0; i < counters; i += 1) stand(stock.counter[i]!, farSide * (free - clear - (i + 0.5) * COUNTER.width), back + COUNTER.behind + clear / 2);

  const islands = stock.middle.length === 0 ? 0 : Math.floor((free * 2 - ISLAND.aisle) / (ISLAND.width + ISLAND.aisle));
  const gap = (free * 2 - islands * ISLAND.width) / (islands + 1);
  for (let i = 0; i < islands; i += 1) stand(stock.middle[i % stock.middle.length]!, -free + gap + ISLAND.width / 2 + i * (ISLAND.width + gap), ISLAND.z);
  hideEasterEgg();
  return fittings;
}

export function postOf(shop: Shop, fittings: readonly Fitting[]): Stance | null {
  if (venueOf(shop.trade)) return null;
  const { counter } = TRADES[shop.trade];
  const till = fittings.find(({ placement }) => counter.includes(placement.asset))?.placement;
  const side = shop.doorX < 0 ? 1 : -1;
  const spot = till ? toWorldSpot({ ...shop, x: till.x, z: till.z }, side * juttingOut(shop.trade), -KEEPER.behind) : toWorldSpot(shop, side * (shop.halfWidth - UNIT_DEPTH - KEEPER.aside), shop.back + KEEPER.out);
  return { ...spot, y: shop.y, rotY: shop.rotY };
}
