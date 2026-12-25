import type { Collider } from "@t3-office/protocol";
import { type Stance, toWorldSpot } from "../world/plan.ts";
import { collideSpaces, type Hall, isInSpace } from "../world/halls.ts";
import type { Vec } from "../world/sculptor.ts";
import { SHOP, type Shop } from "../world/shopPlan.ts";
import { collideDoorway } from "../world/solids.ts";
import type { Reach, Space } from "./hall.ts";
import { venueOf } from "./index.ts";
import type { Room } from "./venue.ts";
import type { Quarter } from "./venuePackage.ts";

const DEEPEST_STEP = 0.5;
const FROM_THE_STREET: Reach = { open: 45, close: 70 };

export interface Threshold {
  readonly x: number;
  readonly z: number;
  isOut(hour: number): boolean;
}

export interface Premises {
  readonly key: object;
  readonly name: string;
  readonly quarter: Quarter;
  readonly folder: string;
  readonly stance: Stance;
  readonly entry: { readonly x: number; readonly z: number };
  readonly reach: Reach;
  readonly room: Room;
  readonly doorways: readonly Collider[];
  readonly knockAt: Threshold | null;
}

export function isInside({ parts }: Pick<Room, "parts">, [across, up, out]: Vec): boolean {
  return parts.some((part) => isInSpace(part, across, up, out));
}

export function roomOf({ halfWidth, back, doorX, decor, building }: Shop): Room {
  const height = SHOP.height - SHOP.floor;
  const parts = [{ quad: { x0: -halfWidth, x1: halfWidth, z0: back, z1: SHOP.front }, low: 0, high: height }];
  return { halfWidth, back, front: SHOP.front, height, deep: DEEPEST_STEP, doorX, paint: decor.paint, seed: building.seed, parts };
}

export function premisesOf(shops: readonly Shop[]): Premises[] {
  return shops.flatMap((shop) => {
    const front = venueOf(shop.trade);
    return front ? [{ key: shop, name: front.name, quarter: "venues", folder: front.name, stance: shop, entry: shop, reach: FROM_THE_STREET, room: roomOf(shop), doorways: [collideDoorway(shop)], knockAt: null }] : [];
  });
}

export function hallPremisesOf(halls: readonly Hall[]): Premises[] {
  return halls.flatMap((hall) => {
    const { decor, building, venue: name, plan } = hall;
    const { x0, x1 } = plan.doors[0]!.quad;
    const roomIn = (parts: readonly Space[]): Room => ({
      halfWidth: Math.max(...parts.flatMap(({ quad }) => [-quad.x0, quad.x1])),
      back: Math.min(...parts.map(({ quad }) => quad.z0)),
      front: Math.max(...parts.map(({ quad }) => quad.z1)),
      height: Math.max(...parts.map(({ high }) => high)),
      deep: DEEPEST_STEP - Math.min(...parts.map(({ low }) => low)),
      doorX: (x0 + x1) / 2,
      paint: decor.paint,
      seed: building.seed,
      parts,
    });
    const own = { name, quarter: "venues", stance: hall, knockAt: null } as const;
    return [
      { ...own, key: hall, folder: name, entry: hall, reach: FROM_THE_STREET, room: { ...roomIn(plan.spaces), front: plan.front }, doorways: collideSpaces(hall, plan.doors) },
      ...plan.wings.map((wing) => ({ ...own, key: wing, folder: wing.folder, entry: toWorldSpot(hall, ...wing.entry), reach: wing.reach, room: roomIn(wing.spaces), doorways: [] })),
    ];
  });
}
