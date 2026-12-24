import type { FurnitureKind, PlacedFurniture } from "./office.ts";

export const TOWN_SEAT = "seat:";

export function isTownSeat(id: string): boolean {
  return id.startsWith(TOWN_SEAT);
}

export function getSeatHeight(kind: FurnitureKind): number {
  if (kind === "beanbag") return 0.44;
  if (kind === "armchair") return 0.46;
  if (kind === "lounge_bench") return 0.46;
  if (kind === "sofa") return 0.49;
  return 0.48;
}

export interface SeatSlotPlacement {
  readonly slot: number;
  readonly x: number;
  readonly y: number;
  readonly rotation: number;
  readonly seatY: number;
}

export function getSeatSlots(item: PlacedFurniture): SeatSlotPlacement[] {
  const seatY = getSeatHeight(item.kind);
  const cos = Math.cos(item.rotation);
  const sin = Math.sin(item.rotation);
  const toWorldOffset = (localX: number, localY: number) => ({
    x: item.x + localX * cos + localY * sin,
    y: item.y - localX * sin + localY * cos,
  });

  if (item.kind === "sofa") {
    return [-20, 0, 20].map((lx, slot) => {
      const p = toWorldOffset(lx, 3.4);
      return { slot, x: p.x, y: p.y, rotation: item.rotation, seatY };
    });
  }
  if (item.kind === "lounge_bench") {
    return [-12.4, 12.4].map((lx, slot) => {
      const p = toWorldOffset(lx, 0);
      return { slot, x: p.x, y: p.y, rotation: item.rotation, seatY };
    });
  }
  if (item.kind === "meeting_table") {
    const blenderAngles = [-Math.PI / 2, Math.PI / 6, (5 * Math.PI) / 6];
    const radius = 19;
    return blenderAngles.map((ang, slot) => {
      const lx = Math.cos(ang) * radius;
      const ly = -Math.sin(ang) * radius;
      const p = toWorldOffset(lx, ly);
      const faceCenterYaw = Math.atan2(item.x - p.x, item.y - p.y);
      return { slot, x: p.x, y: p.y, rotation: faceCenterYaw, seatY };
    });
  }
  if (item.kind === "armchair") {
    const p = toWorldOffset(0, 3.0);
    return [{ slot: 0, x: p.x, y: p.y, rotation: item.rotation, seatY }];
  }
  if (item.kind === "beanbag") {
    return [{ slot: 0, x: item.x, y: item.y, rotation: item.rotation, seatY }];
  }
  return [];
}
