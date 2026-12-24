import type { Lamp } from "../render/lampVolume.ts";
import { STEP } from "./floors.ts";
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
  readonly #covers: readonly Quad[];

  constructor(buildings: readonly Building[]) {
    this.list = buildings.filter(hasShop).map(planShop);
    this.#covers = this.list.map((shop) => boundsOf(shop, [-shop.halfWidth, shop.halfWidth], [shop.back, 0]));
  }

  roomAt(x: number, z: number, y = BLOCK_Y): Shop | null {
    for (let i = 0; i < this.list.length; i += 1) {
      if (!inQuad(this.#covers[i]!, x, z, DOORSTEP)) continue;
      const shop = this.list[i]!;
      if (!isOnStoreyOf(shop, y)) continue;
      const { across, out } = toLocalSpot(shop, x, z);
      const isInDoorway = out > SHOP.front && out < DOORSTEP && Math.abs(across - shop.doorX) < DOOR.w / 2;
      if (isInDoorway || (out <= SHOP.front && out > shop.back && Math.abs(across) < shop.halfWidth)) return shop;
    }
    return null;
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
    const shop = this.roomAt(x, z, y);
    return shop && this.#covers[this.list.indexOf(shop)]!;
  }

  lampsNear(x: number, z: number, y = BLOCK_Y): readonly Lamp[] {
    const shop = this.roomAt(x, z, y);
    return shop ? lampsIn(shop) : [];
  }
}
