import type { Collider } from "@t3-office/protocol";
import { collideSpaces, type Hall } from "../world/halls.ts";
import { type Stance, toWorldSpot } from "../world/plan.ts";
import { SHOP, type Shop } from "../world/shopPlan.ts";
import { collideDoorway } from "../world/solids.ts";
import type { Reach, Space } from "./hall.ts";
import { venueOf } from "./index.ts";
import type { Room } from "./venue.ts";

const DEEPEST_STEP = 0.5;
const FROM_THE_STREET: Reach = { open: 45, close: 70 };

export interface Premises {
  readonly key: object;
  readonly name: string;
  readonly folder: string;
  readonly stance: Stance;
  readonly entry: { readonly x: number; readonly z: number };
  readonly reach: Reach;
  readonly room: Room;
  readonly doorways: readonly Collider[];
}

export function roomOf({ halfWidth, back, doorX, decor, building }: Shop): Room {
  const height = SHOP.height - SHOP.floor;
  const parts = [{ quad: { x0: -halfWidth, x1: halfWidth, z0: back, z1: SHOP.front }, low: 0, high: height }];
  return { halfWidth, back, front: SHOP.front, height, deep: DEEPEST_STEP, doorX, paint: decor.paint, seed: building.seed, parts };
}

export function premisesOf(shops: readonly Shop[]): Premises[] {
  return shops.flatMap((shop) => {
    const front = venueOf(shop.trade);
    return front ? [{ key: shop, name: front.name, folder: front.name, stance: shop, entry: shop, reach: FROM_THE_STREET, room: roomOf(shop), doorways: [collideDoorway(shop)] }] : [];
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
    return [
      { key: hall, name, folder: name, stance: hall, entry: hall, reach: FROM_THE_STREET, room: roomIn(plan.spaces), doorways: collideSpaces(hall, plan.doors) },
      ...plan.wings.map((wing) => ({ key: wing, name, folder: wing.folder, stance: hall, entry: toWorldSpot(hall, ...wing.entry), reach: wing.reach, room: roomIn(wing.spaces), doorways: [] })),
    ];
  });
}
