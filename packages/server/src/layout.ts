import type {
  OfficeLayout,
  OfficeRoom,
  OfficeZone,
  Rect,
  T3ThreadSummary,
} from "@t3-office/protocol";

const ROOM_WIDTH = 400;
const ROOM_HEIGHT = 330;
const ROOM_GAP_X = 48;
const MARGIN_X = 64;
const TOP_ROW_Y = 56;
const HALLWAY_HEIGHT = 136;
const HALLWAY_Y = TOP_ROW_Y + ROOM_HEIGHT + 24;
const BOTTOM_ROW_Y = HALLWAY_Y + HALLWAY_HEIGHT + 24;
const DOOR_WIDTH = 78;

const ACCENT_PALETTE = [
  "#38bdf8",
  "#a78bfa",
  "#34d399",
  "#fbbf24",
  "#f472b6",
  "#fb923c",
];

function colorForIndex(index: number): string {
  return ACCENT_PALETTE[index % ACCENT_PALETTE.length]!;
}

export function pointInRect(x: number, y: number, rect: Rect): boolean {
  return x >= rect.x && x <= rect.x + rect.w && y >= rect.y && y <= rect.y + rect.h;
}

export function buildOfficeLayout(threads: readonly T3ThreadSummary[]): OfficeLayout {
  const columns = Math.max(2, Math.ceil(threads.length / 2));
  const contentWidth =
    MARGIN_X * 2 + columns * ROOM_WIDTH + Math.max(0, columns - 1) * ROOM_GAP_X + 180;
  const width = Math.max(1240, contentWidth);
  const height = BOTTOM_ROW_Y + ROOM_HEIGHT + 64;

  const hallwayRect: Rect = {
    x: MARGIN_X,
    y: HALLWAY_Y,
    w: width - MARGIN_X * 2 - 156,
    h: HALLWAY_HEIGHT,
  };

  const rooms: OfficeRoom[] = [];
  const zones: OfficeZone[] = [];

  for (let i = 0; i < threads.length; i += 1) {
    const thread = threads[i]!;
    const isTop = i % 2 === 0;
    const col = Math.floor(i / 2);
    const roomX = MARGIN_X + col * (ROOM_WIDTH + ROOM_GAP_X);
    const roomY = isTop ? TOP_ROW_Y : BOTTOM_ROW_Y;
    const accent = colorForIndex(i);
    const roomId = `room:${thread.hostId}:${thread.id}`;

    const doorRect: Rect = {
      x: roomX + Math.floor((ROOM_WIDTH - DOOR_WIDTH) / 2),
      y: isTop ? roomY + ROOM_HEIGHT - 12 : roomY - 12,
      w: DOOR_WIDTH,
      h: 24,
    };

    const mainDeskY = isTop ? roomY + 28 : roomY + ROOM_HEIGHT - 140;
    const mainDeskZoneId = `desk:${thread.hostId}:${thread.id}`;
    const mainDeskRect: Rect = {
      x: roomX + 24,
      y: mainDeskY,
      w: ROOM_WIDTH - 48,
      h: 112,
    };

    zones.push({
      id: mainDeskZoneId,
      kind: "main_desk",
      rect: mainDeskRect,
      roomId,
      hostId: thread.hostId,
      threadId: thread.id,
      targetThreadId: thread.id,
      subagentId: null,
      label: thread.title,
      subtitle: thread.model ?? thread.projectName,
      status: thread.status,
      writable: true,
      accentColor: accent,
      agentSeat: {
        x: mainDeskRect.x + mainDeskRect.w / 2,
        y: isTop ? mainDeskRect.y + 30 : mainDeskRect.y + mainDeskRect.h - 30,
      },
    });

    const cubicleZoneIds: string[] = [];
    const visibleSubagents = thread.subagents.slice(0, 3);
    if (visibleSubagents.length > 0) {
      const count = visibleSubagents.length;
      const gap = 12;
      const totalCubiclesWidth = ROOM_WIDTH - 48;
      const cubW = Math.floor((totalCubiclesWidth - gap * (count - 1)) / count);
      const cubH = 104;
      const cubY = isTop ? roomY + 164 : roomY + 56;

      for (let s = 0; s < count; s += 1) {
        const sub = visibleSubagents[s]!;
        const cubX = roomX + 24 + s * (cubW + gap);
        const cubZoneId = `cubicle:${thread.hostId}:${thread.id}:${sub.id}`;
        cubicleZoneIds.push(cubZoneId);

        zones.push({
          id: cubZoneId,
          kind: "cubicle",
          rect: { x: cubX, y: cubY, w: cubW, h: cubH },
          roomId,
          hostId: thread.hostId,
          threadId: thread.id,
          targetThreadId: sub.childThreadId ?? thread.id,
          subagentId: sub.id,
          label: sub.title,
          subtitle: sub.role,
          status: sub.status,
          writable: sub.writable,
          accentColor: accent,
          agentSeat: {
            x: cubX + cubW / 2,
            y: cubY + 30,
          },
        });
      }
    }

    rooms.push({
      id: roomId,
      hostId: thread.hostId,
      threadId: thread.id,
      projectId: thread.projectId,
      projectName: thread.projectName,
      title: thread.title,
      status: thread.status,
      rect: { x: roomX, y: roomY, w: ROOM_WIDTH, h: ROOM_HEIGHT },
      doorRect,
      mainDeskZoneId,
      cubicleZoneIds,
    });
  }

  const newRoomDoor: OfficeZone = {
    id: "action:new-room",
    kind: "new_room_door",
    rect: {
      x: hallwayRect.x + hallwayRect.w + 24,
      y: HALLWAY_Y + 16,
      w: 132,
      h: HALLWAY_HEIGHT - 32,
    },
    roomId: null,
    hostId: null,
    threadId: null,
    targetThreadId: null,
    subagentId: null,
    label: "+ New Room",
    subtitle: "Launch T3 thread",
    status: null,
    writable: false,
    accentColor: "#22c55e",
    agentSeat: null,
  };

  return {
    width,
    height,
    hallwayRect,
    rooms,
    zones,
    newRoomDoor,
  };
}

export function findZoneAtPoint(layout: OfficeLayout, x: number, y: number): OfficeZone | null {
  for (const zone of layout.zones) {
    if (zone.kind === "cubicle" && pointInRect(x, y, zone.rect)) {
      return zone;
    }
  }
  for (const zone of layout.zones) {
    if (zone.kind === "main_desk" && pointInRect(x, y, zone.rect)) {
      return zone;
    }
  }
  for (const room of layout.rooms) {
    if (pointInRect(x, y, room.rect)) {
      return layout.zones.find((z) => z.id === room.mainDeskZoneId) ?? null;
    }
  }
  if (pointInRect(x, y, layout.newRoomDoor.rect)) {
    return layout.newRoomDoor;
  }
  return null;
}
