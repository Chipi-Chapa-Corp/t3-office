import { SIGNS } from "../houseRow.ts";
import type { CityPlan } from "../cityPlan.ts";
import type { Quad } from "../plan.ts";
import { hasShop } from "../shopPlan.ts";
import type { Spot } from "../townPlan.ts";

const NAMED_WITHIN = 9;

export interface Landmark {
  readonly name: string;
  readonly at: Spot;
}

const middleOf = ({ x0, x1, z0, z1 }: Quad): Spot => [(x0 + x1) / 2, (z0 + z1) / 2];
export const isInside = ({ x0, x1, z0, z1 }: Quad, [x, z]: Spot): boolean => x > x0 && x < x1 && z > z0 && z < z1;

export function landmarksOf({ buildings, streets: { halts }, pickupRoad, walkable }: CityPlan): Landmark[] {
  const office: Landmark = { name: "the office", at: [pickupRoad.kerbX, (pickupRoad.slotZ[0] + pickupRoad.slotZ[1]) / 2] };
  const shops = buildings.filter(hasShop).map(({ sign, x, z }): Landmark => ({ name: `the ${SIGNS[sign]!.toLowerCase()}`, at: [x, z] }));
  const stops = halts.map(({ name, shelter }): Landmark => ({ name, at: [shelter.x, shelter.z] }));
  return [office, ...shops, ...stops].filter(({ at }) => isInside(walkable, at));
}

export function landmarkAt(landmarks: readonly Landmark[], [x, z]: Spot): Landmark | null {
  const away = ({ at }: Landmark) => Math.hypot(at[0] - x, at[1] - z);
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
