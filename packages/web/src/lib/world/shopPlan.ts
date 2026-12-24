import { type Trade, TRADES } from "./trades.ts";
import { SIGNS } from "./houseRow.ts";
import { BUILDING_LIFT, GROUND_Y } from "./levels.ts";
import type { FacadeKind } from "./facadeShader.ts";
import { type Building, type HouseStyle, type Room, toLocalSpot } from "./plan.ts";
import type { Panes } from "../render/paneSun.ts";
import { seeded } from "./random.ts";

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

export const REVEAL = 0.3;
const GLASS = -0.1;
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
  readonly panes: Panes;
  readonly decor: Decor;
}

export function cellCentre({ cells, bay }: Pick<Shop, "cells" | "bay">, cell: number): number {
  return (cell + 0.5 - cells / 2) * bay;
}

const FRAMES = { timber: { gap: 0.26, base: 0.55 }, steel: { gap: 0.16, base: 0.24 }, arches: { gap: 0.5, base: 0.42 } } as const;
const TRANSOM = 1.98;
const LOW_ARCH = 0.62;

function planPanes(style: FrontStyle, { cells, bay, door }: Pick<Shop, "cells" | "bay" | "door">): Panes {
  const { gap, base } = FRAMES[style];
  const width = bay - gap;
  const tall = DOOR.h - base;
  const arch = style === "arches" ? Math.min(LOW_ARCH, width / 2) : 0;
  const inRoom = (y: number) => y - SHOP.floor;
  const rails = style === "steel" ? ([base + tall * 0.36, base + tall * 0.7] as const) : style === "arches" ? ([DOOR.h - arch - 0.05, DOOR.h - arch - 0.05] as const) : ([TRANSOM, TRANSOM] as const);
  return {
    bay,
    cells,
    door,
    width,
    base: inRoom(base),
    top: inRoom(DOOR.h),
    arch,
    bars: style === "steel" ? Math.max(3, Math.round(width / 0.5)) : width > 1.7 ? 2 : 1,
    rails: [inRoom(rails[0]), inRoom(rails[1])],
    fanlight: [DOOR.leaf + 0.09, inRoom(DOOR.h) - 0.09],
    glass: GLASS,
  };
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
  const front = kind === "cinema" ? "arches" : FRONTS[style];
  return {
    building,
    x,
    y: DOORSTEP_Y,
    z,
    rotY,
    trade,
    style: front,
    cells,
    bay,
    door,
    doorX: cellCentre({ cells, bay }, door),
    halfWidth: w / 2 - SHOP.wall,
    back,
    height: SHOP.height,
    panes: planPanes(front, { cells, bay, door }),
    canopy: SHOP.canopy,
    lampStep: [bay, (SHOP.front - back) / LAMP_ROWS],
    decor: { wall: pick(wall), pattern, floor, ground, paint: pick(paints) },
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
