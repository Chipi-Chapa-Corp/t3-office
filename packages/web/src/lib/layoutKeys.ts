import type { OfficeLayout } from "@t3-office/protocol";

export function layoutShapeKey(layout: OfficeLayout): string {
  return JSON.stringify({
    w: layout.width,
    h: layout.height,
    hall: [
      layout.hallwayRect.x,
      layout.hallwayRect.y,
      layout.hallwayRect.w,
      layout.hallwayRect.h,
    ],
    door: [
      layout.newRoomDoor.rect.x,
      layout.newRoomDoor.rect.y,
      layout.newRoomDoor.rect.w,
      layout.newRoomDoor.rect.h,
    ],
    janitor: layout.janitorRoom
      ? [
          layout.janitorRoom.rect.x,
          layout.janitorRoom.rect.y,
          layout.janitorRoom.rect.w,
          layout.janitorRoom.rect.h,
        ]
      : null,
    rooms: layout.rooms.map((r) => [
      r.id,
      r.ownerColor,
      r.rect.x,
      r.rect.y,
      r.rect.w,
      r.rect.h,
      r.doorRect.x,
      r.doorRect.y,
      r.doorRect.w,
      r.doorRect.h,
    ]),
    zones: layout.zones.map((z) => [
      z.id,
      z.provider,
      z.rect.x,
      z.rect.y,
      z.rect.w,
      z.rect.h,
    ]),
  });
}

export function layoutLookKey(layout: OfficeLayout): string {
  return JSON.stringify([
    layout.zones.map((z) => [z.id, z.label, z.status]),
    layout.rooms.map((r) => [r.id, r.title, r.unlocked, r.isPrivate, r.hostEnabled]),
  ]);
}
