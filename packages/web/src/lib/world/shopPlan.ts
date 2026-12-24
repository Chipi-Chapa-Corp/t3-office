import { type Trade, TRADES } from "./trades.ts";
import { SIGNS } from "./houseRow.ts";
import { BUILDING_LIFT, GROUND_Y } from "./levels.ts";
import type { FacadeKind } from "./facadeShader.ts";
import { type Building, type HouseStyle, type Room, toLocalSpot } from "./plan.ts";
import { seeded } from "./random.ts";
import { blend } from "./sculptor.ts";

export type FrontStyle = "timber" | "arches" | "steel";

const FRONTS: Readonly<Record<HouseStyle, FrontStyle>> = {
  terrace: "timber",
  boulevard: "arches",
  canal: "timber",
  painted: "timber",
  deco: "steel",
  loft: "steel",
  timber: "timber",
};
const MARGIN = 0.2;
const CELL = 2.15;
const LAMP_ROWS = 3;
const APPROACH = { aside: 1.5, out: 1.4 } as const;
const FACADE_GAP = 0.6;
const CALM_FLOOR = { from: 10, tone: 0xd8c4a4, share: 0.55 } as const;

export const REVEAL = 0.3;
export const SHOP = { wall: 0.16, floor: 0.05, height: 2.86, cut: 2.7, front: -REVEAL, canopy: 2.1 } as const;
export const DOORSTEP_Y = GROUND_Y + BUILDING_LIFT + SHOP.floor;
export const DOOR = { w: 1.4, h: 2.4, jamb: 0.12, leaf: 1.96, z: -REVEAL + 0.06 } as const;

export interface Decor {
  readonly wall: number;
  readonly pattern: number;
  readonly floor: FacadeKind;
  readonly ground: number;
  readonly paint: number;
}

export interface Shop extends Room {
  readonly trade: Trade;
  readonly style: FrontStyle;
  readonly cells: number;
  readonly bay: number;
  readonly door: number;
  readonly doorX: number;
  readonly lampStep: readonly [number, number];
  readonly decor: Decor;
}

export function cellCentre({ cells, bay }: Pick<Shop, "cells" | "bay">, cell: number): number {
  return (cell + 0.5 - cells / 2) * bay;
}

export function hasShop({ kind, sign }: Building): boolean {
  return sign >= 0 && (kind === "shop" || kind === "cinema");
}

export function planShop(building: Building): Shop {
  const { x, z, rotY, w, d, seed, sign, kind, style } = building;
  const rnd = seeded(seed + 17);
  const pick = <T>(list: readonly T[]): T => list[Math.floor(rnd() * list.length)]!;
  const trade = SIGNS[sign]!;
  const { wall, pattern, floor, ground, paints } = TRADES[trade];
  const cells = Math.max(2, Math.round((w - MARGIN * 2) / CELL));
  const bay = (w - MARGIN * 2) / cells;
  const door = Math.floor(rnd() * cells);
  const back = -d + SHOP.wall;
  return {
    building,
    x,
    y: DOORSTEP_Y,
    z,
    rotY,
    trade,
    style: kind === "cinema" ? "arches" : FRONTS[style],
    cells,
    bay,
    door,
    doorX: cellCentre({ cells, bay }, door),
    halfWidth: w / 2 - SHOP.wall,
    back,
    height: SHOP.height,
    canopy: SHOP.canopy,
    lampStep: [bay, (SHOP.front - back) / LAMP_ROWS],
    decor: { wall: pick(wall), pattern, floor, ground: floor === "tiles" && d > CALM_FLOOR.from ? blend(ground, CALM_FLOOR.tone, CALM_FLOOR.share) : ground, paint: pick(paints) },
  };
}

export type Entrance = Pick<Shop, "building" | "x" | "z" | "rotY" | "doorX">;

export function isInShopsWay(shops: readonly Entrance[], x: number, z: number): boolean {
  return shops.some((shop) => {
    const { w, d } = shop.building;
    if (Math.abs(x - shop.x) + Math.abs(z - shop.z) > w + d) return false;
    const { across, out } = toLocalSpot(shop, x, z);
    const isAtDoor = Math.abs(across - shop.doorX) < APPROACH.aside && out > 0 && out < APPROACH.out;
    const isAtWall = Math.abs(across) < w / 2 && out < FACADE_GAP;
    return out > -d && (isAtDoor || isAtWall);
  });
}
