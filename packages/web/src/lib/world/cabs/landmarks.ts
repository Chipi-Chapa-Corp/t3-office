import { SIGNS } from "../houseRow.ts";
import type { CityPlan } from "../cityPlan.ts";
import type { Quad } from "../plan.ts";
import { hasShop } from "../shopPlan.ts";
import type { Spot } from "../townPlan.ts";

const NAMED_WITHIN = 9;
export const SIGNPOST = { aside: 14, apart: 22, up: 2.6 } as const;

export interface Landmark {
  readonly name: string;
  readonly at: Spot;
  readonly on: Spot;
  readonly isAway: boolean;
}

const middleOf = ({ x0, x1, z0, z1 }: Quad): Spot => [(x0 + x1) / 2, (z0 + z1) / 2];
export const isInside = ({ x0, x1, z0, z1 }: Quad, [x, z]: Spot): boolean => x > x0 && x < x1 && z > z0 && z < z1;

export function landmarksOf({ buildings, streets: { halts }, pickupRoad, walkable }: CityPlan): Landmark[] {
  const near: Quad = { x0: walkable.x0 - NAMED_WITHIN, x1: walkable.x1 + NAMED_WITHIN, z0: walkable.z0 - NAMED_WITHIN, z1: walkable.z1 + NAMED_WITHIN };
  const here = (name: string, at: Spot): Landmark => ({ name, at, isAway: false, on: [Math.max(walkable.x0, Math.min(walkable.x1, at[0])), Math.max(walkable.z0, Math.min(walkable.z1, at[1]))] });
  const shops = buildings.filter(hasShop).map(({ sign, x, z }) => here(`the ${SIGNS[sign]!.toLowerCase()}`, [x, z]));
  const stops = halts.map(({ name, shelter }) => here(name, [shelter.x, shelter.z]));
  const outside = [...new Map(stops.filter(({ at }) => !isInside(near, at)).map((stop) => [stop.name, stop])).values()];
  const signs = outside.map((stop, i): Landmark => ({ ...stop, isAway: true, on: [pickupRoad.kerbX + SIGNPOST.aside + i * SIGNPOST.apart, walkable.z1 - SIGNPOST.up] }));
  return [here("the office", [pickupRoad.kerbX, pickupRoad.slotZ[0]!]), ...shops, ...stops].filter(({ at }) => isInside(near, at)).concat(signs);
}

export function landmarkAt(landmarks: readonly Landmark[], [x, z]: Spot): Landmark | null {
  const away = ({ on }: Landmark) => Math.hypot(on[0] - x, on[1] - z);
  return landmarks.filter((landmark) => away(landmark) < NAMED_WITHIN).toSorted((a, b) => away(a) - away(b))[0] ?? null;
}

export interface Chart {
  readonly middle: Spot;
  readonly scale: number;
  readonly halfWidth: number;
  readonly halfHeight: number;
}

export const SHEET = { halfWidth: 0.205, halfHeight: 0.145 } as const;

export function chartOf({ walkable }: Pick<CityPlan, "walkable">): Chart {
  const { x0, x1, z0, z1 } = walkable;
  return { middle: middleOf(walkable), scale: Math.min((SHEET.halfWidth * 2) / (x1 - x0), (SHEET.halfHeight * 2) / (z1 - z0)), ...SHEET };
}

export const ontoChart = ({ middle, scale }: Chart, [x, z]: Spot): Spot => [(x - middle[0]) * scale, (middle[1] - z) * scale];
export const offChart = ({ middle, scale }: Chart, [across, up]: Spot): Spot => [middle[0] + across / scale, middle[1] - up / scale];
