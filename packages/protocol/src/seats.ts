import type { FurnitureKind, PlacedFurniture } from "./office.ts";

export const TOWN_SEAT = "seat:";
const MEETING_CHAIRS = [[0, 17.75], [18.1, -16.8], [-18.1, -16.8]] as const;

export function isTownSeat(id: string): boolean {
  return id.startsWith(TOWN_SEAT);
}

export function getSeatHeight(kind: FurnitureKind): number {
  if (kind === "beanbag") return 0.49;
  if (kind === "armchair") return 0.49;
  if (kind === "lounge_bench") return 0.47;
  return 0.5;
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
    return [-17.5, 0, 17.5].map((lx, slot) => {
      const p = toWorldOffset(lx, 4.75);
      return { slot, x: p.x, y: p.y, rotation: item.rotation, seatY };
    });
  }
  if (item.kind === "lounge_bench") {
    return [-12.4, 12.4].map((lx, slot) => {
      const p = toWorldOffset(lx, 3);
      return { slot, x: p.x, y: p.y, rotation: item.rotation, seatY };
    });
  }
  if (item.kind === "meeting_table") {
    const center = toWorldOffset(0, -5);
    return MEETING_CHAIRS.map(([lx, ly], slot) => {
      const p = toWorldOffset(lx, ly);
      const faceCenterYaw = Math.atan2(center.x - p.x, center.y - p.y);
      return { slot, x: p.x, y: p.y, rotation: faceCenterYaw, seatY };
    });
  }
  if (item.kind === "armchair") {
    const p = toWorldOffset(0, 4.5);
    return [{ slot: 0, x: p.x, y: p.y, rotation: item.rotation, seatY }];
  }
  if (item.kind === "beanbag") {
    const p = toWorldOffset(0, 2.5);
    return [{ slot: 0, x: p.x, y: p.y, rotation: item.rotation, seatY }];
  }
  return [];
}
