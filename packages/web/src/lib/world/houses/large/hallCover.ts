import { MARKET } from "../../../venues/market_hall/marketPlan.ts";
import type { BuildingKind, HallKind, Quad } from "../../plan.ts";

const HIGH = 6;

export interface Cover {
  readonly quad: Quad;
  readonly top: number;
}

function around({ w, d }: { readonly w: number; readonly d: number }, relief: number): Cover {
  return { quad: { x0: -w / 2 - relief, x1: w / 2 + relief, z0: -d - relief, z1: relief }, top: HIGH };
}

export const HALL_COVERS: Readonly<Record<HallKind, readonly Cover[]>> = {
  market_hall: [around(MARKET, 0.25)],
};

export const isLarge = (kind: BuildingKind): kind is HallKind => kind in HALL_COVERS;
