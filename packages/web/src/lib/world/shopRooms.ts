import * as THREE from "three";
import { STEP } from "./floors.ts";
import { BLOCK_Y } from "./levels.ts";
import { boundsOf, type Building, inQuad, type Quad, type Room, toLocalSpot } from "./plan.ts";
import { DOOR, hasShop, planShop, SHOP, type Shop } from "./shopPlan.ts";

const DOORSTEP = 0.1;
const LOOKS_IN_FROM = 7;
const SUN_SEEN_FROM = 18;
const SUN_FADES_OVER = 6;
const HANDOVER = 1.5;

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

  sunniestNear({ x, z }: THREE.Vector3): readonly [room: Shop | null, share: number] {
    const awayFrom = (shop: Shop): number => {
      const { across, out } = toLocalSpot(shop, x, z);
      return Math.hypot(Math.max(0, Math.abs(across) - shop.halfWidth), Math.max(0, out, shop.back - out));
    };
    const [nearest, next] = this.list.map((shop) => ({ shop, away: awayFrom(shop) })).toSorted((a, b) => a.away - b.away);
    if (!nearest) return [null, 0];
    if (nearest.away === 0) return [nearest.shop, 1];
    const lead = next ? next.away - nearest.away : HANDOVER;
    return [nearest.shop, THREE.MathUtils.smoothstep(lead, 0, HANDOVER) * THREE.MathUtils.smoothstep(SUN_SEEN_FROM - nearest.away, 0, SUN_FADES_OVER)];
  }

  coverAt(x: number, z: number, y = BLOCK_Y): Quad | null {
    const shop = this.roomAt(x, z, y);
    return shop && this.#covers[this.list.indexOf(shop)]!;
  }
}
