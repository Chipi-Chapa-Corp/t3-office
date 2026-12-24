import type { Collider } from "@t3-office/protocol";
import type { Quad, Stance } from "../world/plan.ts";
import { SHOP, type Shop } from "../world/shopPlan.ts";
import { collideDoorway } from "../world/solids.ts";
import { venueOf } from "./index.ts";
import type { Room } from "./venue.ts";

const DEEPEST_STEP = 0.5;

export interface Threshold {
  readonly x: number;
  readonly z: number;
}

export interface Premises {
  readonly key: object;
  readonly name: string;
  readonly folder: string;
  readonly stance: Stance;
  readonly room: Room;
  readonly doorway: Collider;
  readonly knockAt: Threshold | null;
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
    return front ? [{ key: shop, name: front.name, folder: `./${front.name}`, stance: shop, room: roomOf(shop), doorway: collideDoorway(shop), knockAt: null }] : [];
  });
}
