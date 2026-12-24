import { getOfficeExteriorBounds, getSkateparkBounds, getVakhterBoothRect, } from "@t3-office/protocol";
const MIN_ROOM_WIDTH = 420;
const MIN_ROOM_HEIGHT = 330;
const CUBICLE_WIDTH = 138;
const CUBICLE_HEIGHT = 116;
const CUBICLE_GAP_X = 64;
const CUBICLE_GAP_Y = 64;
const ROOM_PAD_X = 52;
const ROOM_GAP_X = 56;
const MARGIN_X = 72;
const MARGIN_Y = 64;
const HALLWAY_HEIGHT = 152;
const HALLWAY_GAP = 24;
const FIXED_HALLWAY_Y = 2000;
const DOOR_WIDTH = 90;
export const HALLWAY_ORIGIN_X = MARGIN_X;
export const HALLWAY_ORIGIN_Y = FIXED_HALLWAY_Y;
export const HALLWAY_BAND_HEIGHT = HALLWAY_HEIGHT;
const ACCENT_PALETTE = [
    "#38bdf8",
    "#a78bfa",
    "#34d399",
    "#fbbf24",
    "#f472b6",
    "#fb923c",
];
function colorForIndex(index) {
    return ACCENT_PALETTE[index % ACCENT_PALETTE.length];
}
export function pointInRect(x, y, rect) {
    return x >= rect.x && x <= rect.x + rect.w && y >= rect.y && y <= rect.y + rect.h;
}
export function isPointInOffice(layout, x, y, pad = 0) {
    const h = layout.hallwayRect;
    if (x >= h.x - pad && x <= h.x + h.w + pad && y >= h.y - pad && y <= h.y + h.h + pad) {
        return true;
    }
    const d = layout.newRoomDoor.rect;
    if (x >= h.x + h.w - 4 &&
        x <= d.x + d.w + pad &&
        y >= Math.min(h.y, d.y) - pad &&
        y <= Math.max(h.y + h.h, d.y + d.h) + pad) {
        return true;
    }
    for (const room of layout.rooms) {
        const r = room.rect;
        if (x >= r.x - pad && x <= r.x + r.w + pad && y >= r.y - pad && y <= r.y + r.h + pad) {
            return true;
        }
        const dr = room.doorRect;
        const minY = Math.min(dr.y - 28, h.y);
        const maxY = Math.max(dr.y + dr.h + 28, h.y + h.h);
        if (x >= dr.x - pad && x <= dr.x + dr.w + pad && y >= minY && y <= maxY) {
            return true;
        }
    }
    if (layout.janitorRoom) {
        const r = layout.janitorRoom.rect;
        if (x >= r.x - pad && x <= r.x + r.w + pad && y >= r.y - pad && y <= r.y + r.h + pad) {
            return true;
        }
        const dr = layout.janitorRoom.doorRect;
        const minY = Math.min(dr.y - 28, h.y);
        const maxY = Math.max(dr.y + dr.h + 28, h.y + h.h);
        if (x >= dr.x - pad && x <= dr.x + dr.w + pad && y >= minY && y <= maxY) {
            return true;
        }
    }
    return false;
}
export function isPointInWalkableMap(layout, x, y, pad = 12) {
    if (isPointInOffice(layout, x, y, pad))
        return true;
    const ext = getOfficeExteriorBounds(layout);
    if (x >= ext.x + pad &&
        x <= ext.x + ext.w - pad &&
        y >= ext.y + pad &&
        y <= ext.y + ext.h - pad) {
        return true;
    }
    const skate = getSkateparkBounds(layout);
    if (x >= skate.x + pad &&
        x <= skate.x + skate.w - pad &&
        y >= skate.y + pad &&
        y <= skate.y + skate.h - pad) {
        return true;
    }
    return false;
}
function cubicleCell(seat) {
    const columns = Math.floor((1 + Math.sqrt(1 + 4 * seat)) / 2);
    const rows = columns - 1;
    const step = seat - columns * rows;
    return step < rows ? { column: columns, row: step } : { column: step - rows, row: rows };
}
function sizeRoom(thread, index, slot, seats = thread.subagents.map(({ id }) => id)) {
    const isTop = (slot ?? index) % 2 === 0;
    if (thread.subagents.length === 0) {
        return {
            thread,
            index,
            isTop,
            width: MIN_ROOM_WIDTH,
            height: MIN_ROOM_HEIGHT,
            cubicleCells: [],
        };
    }
    const cubicleCells = thread.subagents.map(({ id }) => cubicleCell(seats.indexOf(id)));
    const cubiclesPerRow = Math.max(...cubicleCells.map(({ column }) => column)) + 1;
    const cubicleRows = Math.max(...cubicleCells.map(({ row }) => row)) + 1;
    const neededWidth = ROOM_PAD_X * 2 + cubiclesPerRow * CUBICLE_WIDTH + (cubiclesPerRow - 1) * CUBICLE_GAP_X;
    const neededHeight = 210 + cubicleRows * CUBICLE_HEIGHT + Math.max(0, cubicleRows - 1) * CUBICLE_GAP_Y + 62;
    return {
        thread,
        index,
        isTop,
        width: Math.max(MIN_ROOM_WIDTH, neededWidth),
        height: Math.max(MIN_ROOM_HEIGHT, neededHeight),
        cubicleCells,
    };
}
export function buildOfficeLayout(threads, colorByHostId, slotByThreadKey, hostMetaById, unlockedThreadKeys, minHallwayWidth, privateThreadKeys, cubicleSeats) {
    const plans = threads.map((thread, index) => {
        const key = `${thread.hostId}:${thread.id}`;
        return sizeRoom(thread, index, slotByThreadKey?.get(key), cubicleSeats?.get(key));
    });
    let maxTopHeight = MIN_ROOM_HEIGHT;
    let maxBottomHeight = MIN_ROOM_HEIGHT;
    for (const plan of plans) {
        if (plan.isTop) {
            maxTopHeight = Math.max(maxTopHeight, plan.height);
        }
        else {
            maxBottomHeight = Math.max(maxBottomHeight, plan.height);
        }
    }
    const hallwayY = FIXED_HALLWAY_Y;
    const bottomRowY = hallwayY + HALLWAY_HEIGHT + HALLWAY_GAP;
    let topCursorX = MARGIN_X;
    let bottomCursorX = MARGIN_X;
    const rooms = [];
    const zones = [];
    for (const plan of plans) {
        const { thread, index, isTop, width: roomW, height: roomH, cubicleCells } = plan;
        const roomX = isTop ? topCursorX : bottomCursorX;
        if (isTop) {
            topCursorX += roomW + ROOM_GAP_X;
        }
        else {
            bottomCursorX += roomW + ROOM_GAP_X;
        }
        const roomY = isTop ? hallwayY - HALLWAY_GAP - roomH : bottomRowY;
        const hostMeta = hostMetaById?.get(thread.hostId);
        const accent = hostMeta?.ownerColor ?? colorByHostId?.get(thread.hostId) ?? colorForIndex(index);
        const roomId = `room:${thread.hostId}:${thread.id}`;
        const doorRect = {
            x: roomX + Math.floor((roomW - DOOR_WIDTH) / 2),
            y: isTop ? roomY + roomH - 12 : roomY - 12,
            w: DOOR_WIDTH,
            h: 24,
        };
        const mainDeskW = Math.min(roomW - ROOM_PAD_X * 2, 340);
        const mainDeskH = 114;
        const mainDeskX = roomX + Math.floor((roomW - mainDeskW) / 2);
        const mainDeskY = isTop ? roomY + 28 : roomY + roomH - mainDeskH - 28;
        const mainDeskZoneId = `desk:${thread.hostId}:${thread.id}`;
        const mainDeskRect = {
            x: mainDeskX,
            y: mainDeskY,
            w: mainDeskW,
            h: mainDeskH,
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
            provider: thread.provider ?? thread.model ?? null,
            agentSeat: {
                x: mainDeskRect.x + mainDeskRect.w / 2,
                y: isTop ? mainDeskRect.y + 34 : mainDeskRect.y + mainDeskRect.h - 34,
            },
        });
        const cubicleZoneIds = [];
        for (const [index, { column, row }] of cubicleCells.entries()) {
            const sub = thread.subagents[index];
            const cubX = roomX + ROOM_PAD_X + column * (CUBICLE_WIDTH + CUBICLE_GAP_X);
            const rowOffset = row * (CUBICLE_HEIGHT + CUBICLE_GAP_Y);
            const cubY = isTop ? roomY + roomH - 76 - CUBICLE_HEIGHT - rowOffset : roomY + 52 + rowOffset;
            const cubZoneId = `cubicle:${thread.hostId}:${thread.id}:${sub.id}`;
            cubicleZoneIds.push(cubZoneId);
            zones.push({
                id: cubZoneId,
                kind: "cubicle",
                rect: { x: cubX, y: cubY, w: CUBICLE_WIDTH, h: CUBICLE_HEIGHT },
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
                provider: sub.provider ?? thread.provider ?? thread.model ?? null,
                agentSeat: {
                    x: cubX + CUBICLE_WIDTH / 2,
                    y: isTop ? cubY + 32 : cubY + CUBICLE_HEIGHT - 32,
                },
            });
        }
        rooms.push({
            id: roomId,
            hostId: thread.hostId,
            threadId: thread.id,
            projectId: thread.projectId,
            projectName: thread.projectName,
            title: thread.title,
            status: thread.status,
            ownerName: hostMeta?.ownerName ?? "",
            ownerUserId: hostMeta?.ownerUserId ?? null,
            ownerColor: accent,
            unlocked: unlockedThreadKeys?.has(`${thread.hostId}:${thread.id}`) ?? false,
            isPrivate: privateThreadKeys?.has(`${thread.hostId}:${thread.id}`) ?? false,
            hostEnabled: hostMeta?.hostEnabled ?? true,
            rect: { x: roomX, y: roomY, w: roomW, h: roomH },
            doorRect,
            mainDeskZoneId,
            cubicleZoneIds,
        });
    }
    const JANITOR_ROOM_W = 244;
    const JANITOR_ROOM_H = 210;
    const janitorX = topCursorX;
    const janitorY = hallwayY - HALLWAY_GAP - JANITOR_ROOM_H;
    const janitorDoorRect = {
        x: janitorX + Math.floor((JANITOR_ROOM_W - DOOR_WIDTH) / 2),
        y: janitorY + JANITOR_ROOM_H - 12,
        w: DOOR_WIDTH,
        h: 24,
    };
    const janitorRoom = {
        id: "room:janitor",
        rect: { x: janitorX, y: janitorY, w: JANITOR_ROOM_W, h: JANITOR_ROOM_H },
        doorRect: janitorDoorRect,
        bedRect: {
            x: janitorX + 24,
            y: janitorY + 26,
            w: 94,
            h: 54,
        },
        mopSpot: {
            x: janitorDoorRect.x + janitorDoorRect.w + 28,
            y: janitorY + JANITOR_ROOM_H - 34,
        },
        label: "Уборщик",
    };
    topCursorX += JANITOR_ROOM_W + ROOM_GAP_X;
    const maxRowRight = Math.max(MARGIN_X + MIN_ROOM_WIDTH * 2 + ROOM_GAP_X, MARGIN_X + Math.max(0, Math.ceil(minHallwayWidth ?? 0)), topCursorX - ROOM_GAP_X, bottomCursorX - ROOM_GAP_X);
    const hallwayW = maxRowRight - MARGIN_X;
    const width = maxRowRight + 190 + MARGIN_X;
    const height = bottomRowY + maxBottomHeight + MARGIN_Y;
    const hallwayRect = {
        x: MARGIN_X,
        y: hallwayY,
        w: hallwayW,
        h: HALLWAY_HEIGHT,
    };
    const booth = getVakhterBoothRect(hallwayRect);
    zones.push({
        id: "vakhter:booth",
        kind: "vakhter",
        rect: {
            x: Math.max(hallwayRect.x, booth.x - 14),
            y: hallwayRect.y,
            w: booth.w + 42,
            h: Math.min(hallwayRect.h, booth.h + 48),
        },
        roomId: null,
        hostId: null,
        threadId: null,
        targetThreadId: null,
        subagentId: null,
        label: "Вахтёр",
        subtitle: "Будка Вахтёра",
        status: null,
        writable: true,
        accentColor: "#d4a855",
        provider: null,
        agentSeat: null,
    });
    const newRoomDoor = {
        id: "action:new-room",
        kind: "new_room_door",
        rect: {
            x: hallwayRect.x + hallwayRect.w + 28,
            y: hallwayY + 18,
            w: 142,
            h: HALLWAY_HEIGHT - 36,
        },
        roomId: null,
        hostId: null,
        threadId: null,
        targetThreadId: null,
        subagentId: null,
        label: "+ Connect T3",
        subtitle: "Link T3 Code host",
        status: null,
        writable: false,
        accentColor: "#22c55e",
        provider: null,
        agentSeat: null,
    };
    return {
        width,
        height,
        hallwayRect,
        rooms,
        zones,
        newRoomDoor,
        janitorRoom,
    };
}
export function findZoneAtPoint(layout, x, y) {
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
    for (const zone of layout.zones) {
        if (zone.kind === "vakhter" && pointInRect(x, y, zone.rect)) {
            return zone;
        }
    }
    if (pointInRect(x, y, layout.newRoomDoor.rect)) {
        return layout.newRoomDoor;
    }
    return null;
}
