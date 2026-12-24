import { MALL, WELL } from "../../../venues/mall/mallPlan.ts";
import { MARKET } from "../../../venues/market_hall/marketPlan.ts";
import type { BuildingKind, HallKind, Quad } from "../../plan.ts";
import { CORNER, STORE } from "./departmentPlan.ts";
import { BUMPS, TOWN_HALL } from "./townHallPlan.ts";

export const ARCH_PIER = { w: 0.9, out: 0.5, foot: 0.1 } as const;
const HIGH = 6;

export interface Cover {
  readonly quad: Quad;
  readonly top: number;
  readonly round: number;
}

function around({ w, d }: { readonly w: number; readonly d: number }, relief: number): Cover {
  return { quad: { x0: -w / 2 - relief, x1: w / 2 + relief, z0: -d - relief, z1: relief }, top: HIGH, round: 0 };
}

const archPier = (side: number): Cover => {
  const middle = side * (WELL.x1 + ARCH_PIER.w / 2);
  const half = (ARCH_PIER.w + ARCH_PIER.foot) / 2;
  return { quad: { x0: middle - half, x1: middle + half, z0: 0, z1: ARCH_PIER.out + ARCH_PIER.foot }, top: HIGH, round: 0 };
};

const MARBLE_FOOT = 0.13;
const [EDGE, BACK] = [STORE.w / 2 + MARBLE_FOOT, -STORE.d - MARBLE_FOOT];
const aroundTheCorner: readonly Cover[] = [
  { quad: { x0: -EDGE, x1: CORNER.x, z0: BACK, z1: MARBLE_FOOT }, top: HIGH, round: 0 },
  { quad: { x0: CORNER.x, x1: EDGE, z0: BACK, z1: CORNER.z }, top: HIGH, round: 0 },
  { quad: { x0: CORNER.x, x1: CORNER.x, z0: CORNER.z, z1: CORNER.z }, top: HIGH, round: CORNER.reach + MARBLE_FOOT },
];

export const HALL_COVERS: Readonly<Record<HallKind, readonly Cover[]>> = {
  shopping_centre: [around(MALL, 0.14), archPier(-1), archPier(1)],
  market_hall: [around(MARKET, 0.25)],
  town_hall: [around(TOWN_HALL, 0.12), ...BUMPS.map(({ x0, x1, out, top }) => ({ quad: { x0, x1, z0: 0, z1: out }, top, round: 0 }))],
  department_store: aroundTheCorner,
};

export const isLarge = (kind: BuildingKind): kind is HallKind => kind in HALL_COVERS;
