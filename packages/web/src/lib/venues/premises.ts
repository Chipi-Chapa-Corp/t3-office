import type { Collider } from "@t3-office/protocol";
import type { Stance } from "../world/plan.ts";
import { collideSpaces, type Hall } from "../world/halls.ts";
import type { Vec } from "../world/sculptor.ts";
import { SHOP, type Shop } from "../world/shopPlan.ts";
import { collideDoorway } from "../world/solids.ts";
import { venueOf } from "./index.ts";
import type { Room } from "./venue.ts";
import type { Quarter } from "./venuePackage.ts";

const DEEPEST_STEP = 0.5;

export interface Threshold {
  readonly x: number;
  readonly z: number;
  isOut(hour: number): boolean;
}

export interface Premises {
  readonly key: object;
  readonly name: string;
  readonly quarter: Quarter;
  readonly stance: Stance;
  readonly room: Room;
  readonly doorways: readonly Collider[];
  readonly knockAt: Threshold | null;
}

export function isInside({ deep, height, parts }: Pick<Room, "deep" | "height" | "parts">, [across, up, out]: Vec): boolean {
  return up > -deep && up < height && parts.some(({ x0, x1, z0, z1 }) => across > x0 && across < x1 && out > z0 && out < z1);
}

export function roomOf({ halfWidth, back, doorX, decor, building }: Shop): Room {
  const parts = [{ x0: -halfWidth, x1: halfWidth, z0: back, z1: SHOP.front }];
  return { halfWidth, back, front: SHOP.front, height: SHOP.height - SHOP.floor, deep: DEEPEST_STEP, doorX, paint: decor.paint, seed: building.seed, parts };
}

export function premisesOf(shops: readonly Shop[]): Premises[] {
  return shops.flatMap((shop) => {
    const front = venueOf(shop.trade);
    return front ? [{ key: shop, name: front.name, quarter: "venues", stance: shop, room: roomOf(shop), doorways: [collideDoorway(shop)], knockAt: null }] : [];
  });
}

export function hallPremisesOf(halls: readonly Hall[]): Premises[] {
  return halls.map((hall) => {
    const { halfWidth, back, height, decor, building, venue, plan } = hall;
    const parts = plan.spaces.map(({ quad }) => quad);
    const deep = DEEPEST_STEP - Math.min(...plan.spaces.map(({ low }) => low));
    const { x0, x1 } = plan.doors[0]!.quad;
    const room = { halfWidth, back, front: plan.front, height, deep, doorX: (x0 + x1) / 2, paint: decor.paint, seed: building.seed, parts };
    return { key: hall, name: venue, quarter: "venues", stance: hall, room, doorways: collideSpaces(hall, plan.doors), knockAt: null };
  });
}
