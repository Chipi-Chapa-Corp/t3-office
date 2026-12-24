import type { AcousticRoom } from "../audio/acoustics.ts";
import type { Lamp } from "../render/lampVolume.ts";
import type { SharedNotes } from "../venues/venue.ts";
import { type FloorPlan, STEP } from "./floors.ts";
import { coverOf, type Hall, isInHall, planHalls } from "./halls.ts";
import { BLOCK_Y } from "./levels.ts";
import { boundsOf, type Building, inQuad, type Quad, type Room, type Stance, toLocalSpot, toWorldSpot } from "./plan.ts";
import { DOOR, hasShop, planShop, SHOP, type Shop } from "./shopPlan.ts";

const DOORSTEP = 0.1;
const LOOKS_IN_FROM = 7;
const LAMPLIGHT = { height: 2.2, reach: 9, color: 0xffd296, strength: 3 } as const;

export function behindWalls(room: Stance & Pick<Room, "halfWidth" | "back" | "height">): Pick<Lamp, "decay" | "room"> {
  const { rotY, halfWidth, back, height, y } = room;
  return { decay: 1.3, room: { ...toWorldSpot(room, 0, back / 2), rotY, halfWidth, halfDepth: -back / 2, floor: y, ceiling: y + height } };
}

export function lampsIn(room: Room): Lamp[] {
  const { height, ...lamp } = LAMPLIGHT;
  return [0.3, 0.75].map((share) => ({ ...lamp, ...behindWalls(room), ...toWorldSpot(room, 0, room.back * share), y: room.y + height }));
}

const isOnStoreyOf = (room: Room, y: number): boolean => y >= room.y - STEP && y <= room.y + room.height;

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

  get acousticRooms(): AcousticRoom[] {
    const doors = [...this.list.map((shop) => [shop, shop.doorX] as const), ...this.halls.map((hall) => [hall, (hall.plan.doors[0]!.quad.x0 + hall.plan.doors[0]!.quad.x1) / 2] as const)];
    return doors.map(([room, doorX]) => {
      const { x0, x1, z0, z1 } = this.#covers.get(room)!;
      return { minX: x0, maxX: x1, minZ: z0, maxZ: z1, door: toWorldSpot(room, doorX, 0), floor: room.decor.floor === "tiles" ? "stone" : "wood" };
    });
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

  windowAt(x: number, z: number, y = BLOCK_Y): { readonly shop: Shop; readonly closeness: number } | null {
    const inFront = this.list.flatMap((shop) => {
      const { across, out } = toLocalSpot(shop, x, z);
      const away = Math.hypot(Math.max(0, Math.abs(across) - shop.halfWidth), Math.max(0, out));
      return out > SHOP.front && away < LOOKS_IN_FROM && isOnStoreyOf(shop, y) ? [{ shop, closeness: 1 - away / LOOKS_IN_FROM }] : [];
    });
    return inFront.toSorted((a, b) => b.closeness - a.closeness)[0] ?? null;
  }

  coverAt(x: number, z: number, y = BLOCK_Y): Quad | null {
    const room = this.premisesAt(x, z, y);
    return room && this.#covers.get(room)!;
  }

  lampsNear(x: number, z: number, y = BLOCK_Y): readonly Lamp[] {
    const room = this.premisesAt(x, z, y);
    return room ? lampsIn(room) : [];
  }
}
