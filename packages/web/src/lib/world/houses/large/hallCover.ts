import { MALL, WELL } from "../../../venues/mall/mallPlan.ts";
import { MARKET } from "../../../venues/market_hall/marketPlan.ts";
import type { HallKind, Quad } from "../../plan.ts";
import { ARCH, PIER } from "./shoppingCentre.ts";

const HIGH = 6;

export interface Cover {
  readonly quad: Quad;
  readonly top: number;
}

function around({ w, d }: { readonly w: number; readonly d: number }, relief: number): Cover {
  return { quad: { x0: -w / 2 - relief, x1: w / 2 + relief, z0: -d - relief, z1: relief }, top: HIGH };
}

const archPier = (side: number): Cover => {
  const middle = side * (WELL.x1 + PIER / 2);
  const half = PIER / 2 + 0.08;
  return { quad: { x0: middle - half, x1: middle + half, z0: 0, z1: ARCH.out + 0.1 }, top: HIGH };
};

export const HALL_COVERS: Readonly<Record<HallKind, readonly Cover[]>> = {
  shopping_centre: [around(MALL, 0.14), archPier(-1), archPier(1)],
  market_hall: [around(MARKET, 0.25)],
};
