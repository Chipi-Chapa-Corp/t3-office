import { type Collider, createCollider, WORLD_SCALE } from "@t3-office/protocol";
import type { HallPlan, Space } from "../venues/hall.ts";
import { venueOf } from "../venues/index.ts";
import { STEP } from "./floors.ts";
import { SIGNS } from "./houseRow.ts";
import { BLOCK_Y } from "./levels.ts";
import { boundsOf, type Building, type Footing, inQuad, type Quad, type Room, toLocalSpot, toWorldSpot } from "./plan.ts";
import { type Decor, DOORSTEP_Y, SHOP } from "./shopPlan.ts";
import { type Trade, TRADES } from "./trades.ts";

export interface Hall extends Room {
  readonly trade: Trade;
  readonly venue: string;
  readonly plan: HallPlan;
  readonly decor: Pick<Decor, "floor" | "paint">;
}

const UNTOUCHED = { read: () => null } as const;

export function planHall(building: Building, venue: string, plan: HallPlan): Hall {
  const { x, z, rotY, sign } = building;
  const trade = SIGNS[sign]!;
  const { spaces, entrance } = plan;
  const { floor, paints } = TRADES[trade];
  return {
    building,
    x,
    y: DOORSTEP_Y - entrance,
    z,
    rotY,
    trade,
    venue,
    plan,
    halfWidth: Math.max(...spaces.flatMap(({ quad: { x0, x1 } }) => [-x0, x1])),
    back: Math.min(...spaces.map(({ quad: { z0 } }) => z0)),
    height: Math.max(...spaces.map(({ high }) => high)),
    canopy: SHOP.canopy,
    decor: { floor, paint: paints[0]! },
  };
}

export function planHalls(buildings: readonly Building[]): Hall[] {
  return buildings.flatMap((building) => {
    const front = building.kind === "hall" ? venueOf(SIGNS[building.sign]!) : undefined;
    return front?.hall ? [planHall(building, front.name, front.hall)] : [];
  });
}

export function pitsOf(hall: Hall): Quad[] {
  return hall.plan.floors(hall, UNTOUCHED).pits.map(({ x0, x1, z0, z1 }) => boundsOf(hall, [x0, x1], [z0, z1]));
}

export function isInSpace({ quad, low, high }: Space, across: number, up: number, out: number): boolean {
  return inQuad(quad, across, out) && up >= low - STEP && up <= high;
}

export function isInHall(hall: Hall, x: number, z: number, y: number): boolean {
  const { across, out } = toLocalSpot(hall, x, z);
  return [hall.plan, ...hall.plan.wings].some(({ spaces }) => spaces.some((space) => isInSpace(space, across, y - hall.y, out)));
}

export function coverOf(hall: Hall): Quad {
  return boundsOf(hall, [-hall.halfWidth, hall.halfWidth], [hall.back, hall.plan.front]);
}

export function collideSpaces(at: Footing & { readonly y: number }, spaces: readonly Space[]): Collider[] {
  return spaces.map(({ quad: { x0, x1, z0, z1 }, low, high }) => {
    const { x, z } = toWorldSpot(at, (x0 + x1) / 2, (z0 + z1) / 2);
    const floor = at.y - BLOCK_Y;
    return { ...createCollider(x / WORLD_SCALE, z / WORLD_SCALE, (x1 - x0) / 2 / WORLD_SCALE, (z1 - z0) / 2 / WORLD_SCALE, floor + high, at.rotY), bottom: floor + low };
  });
}
