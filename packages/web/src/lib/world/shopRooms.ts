import type { Lamp } from "../render/lampVolume.ts";
import { boundsOf, type Building, inQuad, type Quad, type Stance, toLocalSpot, toWorldSpot } from "./plan.ts";
import { DOOR, hasShop, planShop, SHOP, type Shop } from "./shopPlan.ts";

const DOORSTEP = 0.1;
const LOOKS_IN_FROM = 7;
const LAMPLIGHT = { height: 2.2, reach: 9, color: 0xffd296, strength: 3 } as const;

export function lampsIn(stance: Stance, { halfWidth, back }: Pick<Shop, "halfWidth" | "back">, height: number): Pick<Lamp, "decay" | "room"> {
  const { rotY, y } = stance;
  return { decay: 1.3, room: { ...toWorldSpot(stance, 0, back / 2), rotY, halfWidth, halfDepth: -back / 2, floor: y, ceiling: y + height } };
}

export class ShopRooms {
  readonly list: readonly Shop[];
  readonly #covers: readonly Quad[];

  constructor(buildings: readonly Building[]) {
    this.list = buildings.filter(hasShop).map(planShop);
    this.#covers = this.list.map((shop) => boundsOf(shop, [-shop.halfWidth, shop.halfWidth], [shop.back, 0]));
  }

  roomAt(x: number, z: number): Shop | null {
    for (let i = 0; i < this.list.length; i += 1) {
      if (!inQuad(this.#covers[i]!, x, z, DOORSTEP)) continue;
      const shop = this.list[i]!;
      const { across, out } = toLocalSpot(shop, x, z);
      const isInDoorway = out > SHOP.front && out < DOORSTEP && Math.abs(across - shop.doorX) < DOOR.w / 2;
      if (isInDoorway || (out <= SHOP.front && out > shop.back && Math.abs(across) < shop.halfWidth)) return shop;
    }
    return null;
  }

  windowAt(x: number, z: number): { readonly shop: Shop; readonly closeness: number } | null {
    const inFront = this.list.flatMap((shop) => {
      const { across, out } = toLocalSpot(shop, x, z);
      const away = Math.hypot(Math.max(0, Math.abs(across) - shop.halfWidth), Math.max(0, out));
      return out > SHOP.front && away < LOOKS_IN_FROM ? [{ shop, closeness: 1 - away / LOOKS_IN_FROM }] : [];
    });
    return inFront.toSorted((a, b) => b.closeness - a.closeness)[0] ?? null;
  }

  coverAt(x: number, z: number): Quad | null {
    const shop = this.roomAt(x, z);
    return shop && this.#covers[this.list.indexOf(shop)]!;
  }

  lampsNear(x: number, z: number): readonly Lamp[] {
    const shop = this.roomAt(x, z);
    if (!shop) return [];
    const { height, ...lamp } = LAMPLIGHT;
    return [0.3, 0.75].map((share) => ({ ...lamp, ...lampsIn(shop, shop, SHOP.height), ...toWorldSpot(shop, 0, shop.back * share), y: shop.y + height }));
  }
}
