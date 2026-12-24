import { raiseHouse } from "../houses.ts";
import type { Building, HouseStyle, Quad } from "../plan.ts";
import { type Alcove, DOOR_ZONE, type Ledge, type Pane, Site, STOREY } from "../site.ts";
import { gateOf, isCentred, planGround } from "./groundPlan.ts";
import type { Lot, Side } from "./house.ts";
import { isYard, planYard } from "./yard.ts";

export const SLAB = 0.2;
export const PARTITION = 0.1;
export const THICK = { street: 0.3, party: 0.15 } as const;
export const STAIR = { risers: 16, tread: 0.25, flight: 0.9, landing: 0.9 } as const;
const STAIR_DEPTH = STAIR.landing * 2 + (STAIR.risers / 2 - 1) * STAIR.tread;
const STRIPS = [1.9, 1.95, 1.85, 2, 2.05, 2.1, 2.15, 2.2, 2.25, 2.3] as const;
const FLAT_DOOR = { w: 0.86, h: 2.05 } as const;
const CLEARANCE = 0.03;
const PARALLEL = 0.1;
const UNDER_THE_CORNICE = 0.35;
const CORNICED: ReadonlySet<Building["roof"]> = new Set(["flat", "mansard"]);
const HALF_PI = Math.PI / 2;
const ONE_FAMILY: ReadonlySet<HouseStyle> = new Set(["painted", "timber"]);

export interface Storey {
  readonly y: number;
  readonly height: number;
}

export interface Doorway {
  readonly storey: number;
  readonly x: number;
  readonly z: number;
  readonly turn: number;
  readonly w: number;
  readonly h: number;
}

export interface Window extends Doorway {
  readonly y: number;
  readonly arch: number;
  readonly balcony: Ledge | null;
}

export interface Part extends Quad {
  readonly storey: number;
}

export interface Bay extends Part, Pick<Alcove, "sill" | "hole"> {}

export interface Flat {
  readonly id: string;
  readonly parts: readonly Part[];
  readonly door: Doorway;
  readonly windows: readonly Window[];
  readonly bays: readonly Bay[];
}

export interface Stairwell extends Quad {
  readonly from: "street" | "yard";
  readonly lowest: number;
  readonly entry: Doorway;
  readonly halls: readonly Part[];
  readonly windows: readonly Window[];
}

export interface HousePlan {
  readonly storeys: readonly Storey[];
  readonly stair: Stairwell;
  readonly flats: readonly Flat[];
}

type Span = readonly [low: number, high: number];

interface Facade {
  readonly windows: readonly Window[];
  readonly bays: readonly Bay[];
}

function storeysOf(b: Building): readonly Storey[] {
  const ground = b.sign < 0 ? planGround(b).door.y : 0;
  return Array.from({ length: b.floors }, (_, floor) => {
    const y = floor === 0 ? ground : DOOR_ZONE + (floor - 1) * STOREY;
    return { y, height: DOOR_ZONE + floor * STOREY - (floor === b.floors - 1 && CORNICED.has(b.roof) ? UNDER_THE_CORNICE : SLAB) - y };
  });
}

function readFacade(b: Building, lot: Lot, storeys: readonly Storey[]): Facade {
  const site = new Site();
  site.clear(0, 0);
  site.open({ ...b, x: 0, z: 0, rotY: 0 }, 0);
  raiseHouse(site, b, lot);
  const storeyAt = (y: number) => storeys.findLastIndex((storey) => storey.y < y + CLEARANCE);
  const isIndoors = ({ y, h }: Pane) => y + h < storeys.at(-1)!.y + storeys.at(-1)!.height + SLAB;
  const balconyOf = ({ x, y, z, turn }: Pane) => site.balconies.find((ledge) => Math.cos(ledge.turn - turn) > 1 - PARALLEL && Math.abs(ledge.y - y) < 0.3 && Math.hypot(ledge.x - x, ledge.z - z) < ledge.w / 2) ?? null;
  return {
    windows: site.panes.filter(isIndoors).map((pane) => {
      const storey = storeyAt(pane.y);
      const { x, z, turn, w, h, arch } = pane;
      return { storey, x, z, turn, w, h, arch, y: pane.y - storeys[storey]!.y, balcony: balconyOf(pane) };
    }),
    bays: site.alcoves.map(({ x, y, z, turn, half, out, sill, hole }) => {
      const [across, along] = [Math.abs(Math.cos(turn)) * half + Math.abs(Math.sin(turn)) * out, Math.abs(Math.sin(turn)) * half + Math.abs(Math.cos(turn)) * out];
      return { storey: storeyAt(y), x0: x - across, x1: x + across, z0: z - (Math.cos(turn) < -0.5 ? along : 0), z1: z + (Math.cos(turn) > 0.5 ? along : 0), sill, hole };
    }),
  };
}

function cutsWindow({ windows }: Facade, partition: number): boolean {
  return windows.some(({ x, w, turn }) => Math.abs(Math.sin(turn)) < PARALLEL && Math.abs(x - partition) < w / 2 + PARTITION / 2 + CLEARANCE);
}

function placeStrip(b: Building, side: Side, facade: Facade): Span {
  if (isCentred(b)) return [-STRIPS[0] / 2, STRIPS[0] / 2];
  const wall = side * (b.w / 2 - THICK.party);
  const width = STRIPS.find((strip) => !cutsWindow(facade, wall - side * (strip + PARTITION / 2))) ?? STRIPS[0];
  return side < 0 ? [wall, wall + width] : [wall - width, wall];
}

function contains({ x0, x1, z0, z1 }: Quad, x: number, z: number): boolean {
  return x > x0 - THICK.street && x < x1 + THICK.street && z > z0 - THICK.street && z < z1 + THICK.street;
}

function seenFrom<T extends { readonly storey: number }>(parts: readonly Part[], list: readonly T[], at: (item: T) => readonly [number, number]): readonly T[] {
  return list.filter((item) => parts.some((part) => part.storey === item.storey && contains(part, ...at(item))));
}

export function planHouse(b: Building, lot: Lot): HousePlan | null {
  const hasShopBelow = b.sign >= 0;
  if (hasShopBelow && !isYard(lot.behind)) return null;
  const { door } = planGround(b);
  const storeys = storeysOf(b);
  const facade = readFacade(b, lot, storeys);
  const side: Side = hasShopBelow ? (planYard(b).side < 0 ? 1 : -1) : door.x < 0 ? -1 : 1;
  const [strip0, strip1] = placeStrip(b, side, facade);
  const [left, right, back, front] = [THICK.party - b.w / 2, b.w / 2 - THICK.party, THICK.street - b.d, -THICK.street];
  const stairFront = back + STAIR_DEPTH;
  const from = hasShopBelow ? "yard" : "street";
  const landing = from === "yard" ? back + STAIR.landing / 2 : stairFront - STAIR.landing / 2;
  const lowest = hasShopBelow ? 1 : 0;
  const gate = gateOf(b);
  const floors = storeys.map((_, storey) => storey).slice(lowest);
  const isWhole = ONE_FAMILY.has(b.style);
  const sides = isCentred(b) ? ([-1, 1] as const) : ([side < 0 ? 1 : -1] as const);
  const partsOn = (storey: number, at: Side): readonly Part[] => {
    const isPassage = storey === 0 && gate !== null;
    const inner = gate && isPassage ? gate.w / 2 + THICK.party : 0;
    const main: Part = at < 0 ? { storey, x0: left, x1: isPassage ? -inner : strip0 - PARTITION, z0: back, z1: front } : { storey, x0: isPassage ? inner : strip1 + PARTITION, x1: right, z0: back, z1: front };
    if (storey === 0 || at !== sides.at(-1)) return [main];
    return [main, { storey, x0: strip0, x1: strip1, z0: stairFront + PARTITION, z1: front }];
  };
  const doorOn = (storey: number, at: Side): Doorway => {
    const isPassage = storey === 0 && gate !== null;
    if (isPassage) return { storey, x: (at * (gate.w + THICK.party)) / 2, z: -b.d / 2, turn: at * HALF_PI, ...FLAT_DOOR };
    return { storey, x: at < 0 ? strip0 - PARTITION / 2 : strip1 + PARTITION / 2, z: landing, turn: at * HALF_PI, ...FLAT_DOOR };
  };
  const entry: Doorway = hasShopBelow
    ? { storey: 1, x: (strip0 + strip1) / 2, z: -b.d, turn: Math.PI, ...FLAT_DOOR }
    : { storey: 0, x: door.x, z: 0, turn: 0, w: door.w, h: door.h };
  const indoors = (at: number, low: number, high: number) => Math.min(Math.max(at, low + CLEARANCE), high - CLEARANCE);
  const furnish = (id: string, parts: readonly Part[], flatDoor: Doorway): Flat => ({
    id,
    parts,
    door: flatDoor,
    windows: seenFrom(parts, facade.windows, ({ x, z }) => [x, z]),
    bays: seenFrom(parts, facade.bays, ({ x0, x1, z0, z1 }) => [indoors((x0 + x1) / 2, -b.w / 2, b.w / 2), indoors((z0 + z1) / 2, -b.d, 0)]),
  });
  const halls: readonly Part[] = [
    ...(hasShopBelow ? [] : [{ storey: 0, x0: strip0, x1: strip1, z0: stairFront, z1: front }]),
    ...floors.map((storey) => ({ storey, x0: strip0, x1: strip1, z0: back, z1: stairFront })),
  ];
  const homes = isWhole
    ? [furnish("home", floors.flatMap((storey) => [...partsOn(storey, sides[0]), ...halls.filter((hall) => hall.storey === storey)]), entry)]
    : floors.flatMap((storey) => sides.map((at) => furnish(`${storey}${at < 0 ? "a" : "b"}`, partsOn(storey, at), doorOn(storey, at))));
  return {
    storeys,
    stair: { x0: strip0, x1: strip1, z0: back, z1: stairFront, from, lowest, entry, halls, windows: seenFrom(halls, facade.windows, ({ x, z }) => [x, z]) },
    flats: homes,
  };
}
