import type { FurnitureKind, PlacedFurniture } from "./office.ts";

export const TOWN_SEAT = "seat:";
const MEETING_CHAIRS = [[0, 17.75], [18.1, -16.8], [-18.1, -16.8]] as const;
const SEATS: Partial<Record<FurnitureKind, readonly (readonly [number, number])[]>> = {
  sofa: [[-17.5, 4.75], [0, 4.75], [17.5, 4.75]],
  lounge_bench: [[-12.4, 3], [12.4, 3]],
  armchair: [[0, 4.5]],
  beanbag: [[0, 2.5]],
};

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

  if (item.kind === "meeting_table") {
    const center = toWorldOffset(0, -5);
    return MEETING_CHAIRS.map(([lx, ly], slot) => {
      const p = toWorldOffset(lx, ly);
      const faceCenterYaw = Math.atan2(center.x - p.x, center.y - p.y);
      return { slot, x: p.x, y: p.y, rotation: faceCenterYaw, seatY };
    });
  }
  return (SEATS[item.kind] ?? []).map(([lx, ly], slot) => {
    const p = toWorldOffset(lx, ly);
    return { slot, x: p.x, y: p.y, rotation: item.rotation, seatY };
  });
}
