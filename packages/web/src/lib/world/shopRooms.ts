import * as THREE from "three";
import type { SharedNotes } from "../venues/venue.ts";
import { type FloorPlan, STEP } from "./floors.ts";
import { coverOf, type Hall, isInHall, planHalls } from "./halls.ts";
import { BLOCK_Y } from "./levels.ts";
import { boundsOf, type Building, inQuad, type Quad, type Room, toLocalSpot } from "./plan.ts";
import { DOOR, hasShop, planShop, SHOP, type Shop } from "./shopPlan.ts";

const DOORSTEP = 0.1;
const SUN_SEEN_FROM = 18;
const SUN_FADES_OVER = 6;
const HANDOVER = 1.5;

const isOnStoreyOf = (room: Room, y: number): boolean => y >= room.y - STEP && y <= room.y + room.height;

export function sunniestNear(shops: readonly Shop[], { x, z }: Pick<THREE.Vector3, "x" | "z">): readonly [room: Shop | null, share: number] {
  const awayFrom = (shop: Shop): number => {
    const { across, out } = toLocalSpot(shop, x, z);
    return Math.hypot(Math.max(0, Math.abs(across) - shop.halfWidth), Math.max(0, out, shop.back - out));
  };
  const [nearest, next] = shops.map((shop) => ({ shop, away: awayFrom(shop) })).toSorted((a, b) => a.away - b.away);
  if (!nearest) return [null, 0];
  if (nearest.away === 0) return [nearest.shop, 1];
  const lead = next ? next.away - nearest.away : HANDOVER;
  return [nearest.shop, THREE.MathUtils.smoothstep(lead, 0, HANDOVER) * THREE.MathUtils.smoothstep(SUN_SEEN_FROM - nearest.away, 0, SUN_FADES_OVER)];
}

export class ShopRooms {
  readonly list: readonly Shop[];
  readonly halls: readonly Hall[];
  readonly #plots: readonly (readonly [Shop, Quad])[];
  readonly #covers: ReadonlyMap<Shop | Hall, Quad>;

  constructor(buildings: readonly Building[]) {
    this.list = buildings.filter(hasShop).map(planShop);
    this.halls = planHalls(buildings);
    this.#plots = this.list.map((shop) => [shop, boundsOf(shop, [-shop.halfWidth, shop.halfWidth], [shop.back, 0])] as const);
    this.#covers = new Map<Shop | Hall, Quad>([
      ...this.#plots,
      ...this.halls.map((hall) => [hall, coverOf(hall)] as const),
    ]);
  }

  roomAt(x: number, z: number, y = BLOCK_Y): Shop | null {
    for (const [shop, cover] of this.#plots) {
      if (!inQuad(cover, x, z, DOORSTEP) || !isOnStoreyOf(shop, y)) continue;
      const { across, out } = toLocalSpot(shop, x, z);
      const isInDoorway = out > SHOP.front && out < DOORSTEP && Math.abs(across - shop.doorX) < DOOR.w / 2;
      if (isInDoorway || (out <= SHOP.front && out > shop.back && Math.abs(across) < shop.halfWidth)) return shop;
    }
    return null;
  }

  premisesAt(x: number, z: number, y = BLOCK_Y): Shop | Hall | null {
    return this.roomAt(x, z, y) ?? this.halls.find((hall) => isInHall(hall, x, z, y)) ?? null;
  }

  notesIn(_: Hall): Pick<SharedNotes, "read"> {
    return { read: () => null };
  }

  planFloors(): FloorPlan[] {
    return this.halls.map((hall) => hall.plan.floors(hall, this.notesIn(hall)));
  }

  coverAt(x: number, z: number, y = BLOCK_Y): Quad | null {
    const room = this.premisesAt(x, z, y);
    return room && this.#covers.get(room)!;
  }
}
