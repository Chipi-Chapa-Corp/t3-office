import { STEP } from "./floors.ts";
import { BLOCK_Y } from "./levels.ts";
import { boundsOf, type Building, inQuad, type Quad, type Room, toLocalSpot, toWorldSpot } from "./plan.ts";
import { DOOR, hasShop, planShop, SHOP, type Shop } from "./shopPlan.ts";

const DOORSTEP = 0.1;
const LAMPLIGHT = { height: 2.2, reach: 9, color: 0xffd296, strength: 3 } as const;

export interface RoomLamp {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly reach: number;
  readonly color: number;
  readonly strength: number;
}

export function lampsIn(room: Room): RoomLamp[] {
  const { height, ...lamp } = LAMPLIGHT;
  return [0.3, 0.75].map((share) => ({ ...lamp, ...toWorldSpot(room, 0, room.back * share), y: room.y + height }));
}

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
      if (y < shop.y - STEP || y > shop.y + shop.height) continue;
      const { across, out } = toLocalSpot(shop, x, z);
      const isInDoorway = out > SHOP.front && out < DOORSTEP && Math.abs(across - shop.doorX) < DOOR.w / 2;
      if (isInDoorway || (out <= SHOP.front && out > shop.back && Math.abs(across) < shop.halfWidth)) return shop;
    }
    return null;
  }

  coverAt(x: number, z: number, y = BLOCK_Y): Quad | null {
    const shop = this.roomAt(x, z, y);
    return shop && this.#covers[this.list.indexOf(shop)]!;
  }

  lampsNear(x: number, z: number, y = BLOCK_Y): readonly RoomLamp[] {
    const shop = this.roomAt(x, z, y);
    return shop ? lampsIn(shop) : [];
  }
}
