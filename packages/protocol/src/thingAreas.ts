import { type OfficeLayout, type Rect, WORLD_SCALE } from "./office.ts";
import type { ThingFrame, ThingSpot } from "./things.ts";

const ROOM = "room:";

export function roomArea(roomId: string): string {
  return ROOM + roomId;
}

export function isOfficeArea(area: string): boolean {
  return area === "hall" || area === "patio" || area.startsWith(ROOM);
}

export function findOfficeArea(layout: OfficeLayout, area: string): Rect | null {
  if (area === "hall") return layout.hallwayRect;
  if (area === "patio") return layout.newRoomDoor.rect;
  return layout.rooms.find(({ id }) => roomArea(id) === area)?.rect ?? null;
}

export function locateInArea({ isEast, isSouth }: ThingFrame, { at: [x, , z] }: ThingSpot, area: Rect): { readonly x: number; readonly y: number } {
  return {
    x: area.x + (isEast ? area.w : 0) + x / WORLD_SCALE,
    y: area.y + (isSouth ? area.h : 0) + z / WORLD_SCALE,
  };
}
