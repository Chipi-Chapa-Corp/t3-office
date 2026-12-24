import type { Collider } from "@t3-office/protocol";
import type { Quad, Stance } from "../world/plan.ts";
import { collideSpaces, type Hall } from "../world/halls.ts";
import { SHOP, type Shop } from "../world/shopPlan.ts";
import { collideDoorway } from "../world/solids.ts";
import { venueOf } from "./index.ts";
import type { Room } from "./venue.ts";

const DEEPEST_STEP = 0.5;

export interface Premises {
  readonly key: object;
  readonly name: string;
  readonly stance: Stance;
  readonly room: Room;
  readonly doorways: readonly Collider[];
}

export function isWithin(parts: readonly Quad[], x: number, z: number): boolean {
  return parts.some(({ x0, x1, z0, z1 }) => x > x0 && x < x1 && z > z0 && z < z1);
}

export function roomOf({ halfWidth, back, doorX, decor, building }: Shop): Room {
  const parts = [{ x0: -halfWidth, x1: halfWidth, z0: back, z1: SHOP.front }];
  return { halfWidth, back, front: SHOP.front, height: SHOP.height - SHOP.floor, deep: DEEPEST_STEP, doorX, paint: decor.paint, seed: building.seed, parts };
}

export function premisesOf(shops: readonly Shop[]): Premises[] {
  return shops.flatMap((shop) => {
    const front = venueOf(shop.trade);
    return front ? [{ key: shop, name: front.name, stance: shop, room: roomOf(shop), doorways: [collideDoorway(shop)] }] : [];
  });
}

export function hallPremisesOf(halls: readonly Hall[]): Premises[] {
  return halls.map((hall) => {
    const { halfWidth, back, height, decor, building, venue, plan } = hall;
    const parts = plan.spaces.map(({ quad }) => quad);
    const deep = DEEPEST_STEP - Math.min(...plan.spaces.map(({ low }) => low));
    const { x0, x1 } = plan.doors[0]!.quad;
    const room = { halfWidth, back, front: plan.front, height, deep, doorX: (x0 + x1) / 2, paint: decor.paint, seed: building.seed, parts };
    return { key: hall, name: venue, stance: hall, room, doorways: collideSpaces(hall, plan.doors) };
  });
}
