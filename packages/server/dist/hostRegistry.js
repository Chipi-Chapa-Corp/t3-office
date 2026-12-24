import crypto from "node:crypto";
import { getFurnitureHalfExtents, getVakhterBoothRect, } from "@t3-office/protocol";
import { DemoT3HostAdapter, DirectT3Transport, LiveT3HostAdapter, } from "@t3-office/t3-bridge";
import { seatSubagents } from "./cubicleSeats.js";
import { isVakhterThreadTitle } from "./discord/hotwords.js";
import { HALLWAY_BAND_HEIGHT, HALLWAY_ORIGIN_X, HALLWAY_ORIGIN_Y, } from "./layout.js";
const MAX_REMEMBERED_ROOMS = 200;
const SERVER_FURNITURE_FOOTPRINTS = {
    sofa: { w: 86, h: 36 },
    armchair: { w: 38, h: 36 },
    beanbag: { w: 34, h: 34 },
    lounge_bench: { w: 72, h: 32 },
    meeting_table: { w: 76, h: 76 },
    coffee_table: { w: 50, h: 34 },
    plant: { w: 28, h: 28 },
    bookshelf: { w: 48, h: 18 },
    espresso_bar: { w: 54, h: 28 },
    arcade: { w: 30, h: 32 },
    slot_machine: { w: 32, h: 32 },
    floor_lamp: { w: 20, h: 20 },
    table_lamp: { w: 22, h: 22 },
    neon_sign: { w: 26, h: 20 },
    jukebox: { w: 42, h: 26 },
    whiteboard: { w: 52, h: 18 },
    ping_pong: { w: 94, h: 56 },
    aquarium: { w: 58, h: 26 },
    fireplace: { w: 54, h: 26 },
    chess_table: { w: 30, h: 34 },
    vending_machine: { w: 38, h: 32 },
    synth_station: { w: 48, h: 26 },
    spray_rack: { w: 40, h: 24 },
    ride_rack: { w: 46, h: 24 },
    mop_bucket: { w: 28, h: 22 },
    gong: { w: 48, h: 28 },
};
function rotatedHalfExtents(kind, rotation) {
    const fp = SERVER_FURNITURE_FOOTPRINTS[kind];
    const c = Math.abs(Math.cos(rotation));
    const s = Math.abs(Math.sin(rotation));
    return {
        hw: (fp.w * c + fp.h * s) / 2,
        hh: (fp.w * s + fp.h * c) / 2,
    };
}
function rectsIntersect(a, b, pad = 0) {
    return (a.x < b.x + b.w + pad &&
        a.x + a.w + pad > b.x &&
        a.y < b.y + b.h + pad &&
        a.y + a.h + pad > b.y);
}
function makeItemBox(cx, cy, hw, hh) {
    return { x: cx - hw, y: cy - hh, w: hw * 2, h: hh * 2 };
}
function roomDoorClearanceRect(room) {
    const doorOnBottom = room.doorRect.y > room.rect.y + room.rect.h / 2;
    const doorLineY = doorOnBottom ? room.rect.y + room.rect.h : room.rect.y;
    return {
        x: room.doorRect.x - 16,
        y: doorOnBottom ? doorLineY - 52 : doorLineY - 8,
        w: room.doorRect.w + 32,
        h: 60,
    };
}
function hallwayObstacleRects(layout) {
    const h = layout.hallwayRect;
    const obstacles = [];
    const booth = getVakhterBoothRect(h);
    obstacles.push({
        x: booth.x - 2,
        y: booth.y - 2,
        w: booth.w + 4,
        h: booth.h + 6,
    });
    for (const room of layout.rooms) {
        const dr = room.doorRect;
        const doorOnBottom = dr.y > room.rect.y + room.rect.h / 2;
        obstacles.push({
            x: dr.x,
            y: doorOnBottom ? h.y : h.y + h.h - 28,
            w: dr.w,
            h: 28,
        });
    }
    obstacles.push({
        x: h.x + h.w / 2 - 44,
        y: h.y + h.h - 28,
        w: 88,
        h: 28,
    });
    return obstacles;
}
const WALL_SNAP_PX = 56;
function captureRoomAnchor(x, y, room) {
    const r = room.rect;
    const dxLeft = x - r.x;
    const dxRight = r.x + r.w - x;
    const dyTop = y - r.y;
    const dyBottom = r.y + r.h - y;
    let edgeX;
    let offsetX;
    if (dxLeft <= WALL_SNAP_PX && dxLeft <= dxRight) {
        edgeX = "left";
        offsetX = Math.round(dxLeft);
    }
    else if (dxRight <= WALL_SNAP_PX) {
        edgeX = "right";
        offsetX = Math.round(dxRight);
    }
    let edgeY;
    let offsetY;
    if (dyTop <= WALL_SNAP_PX && dyTop <= dyBottom) {
        edgeY = "top";
        offsetY = Math.round(dyTop);
    }
    else if (dyBottom <= WALL_SNAP_PX) {
        edgeY = "bottom";
        offsetY = Math.round(dyBottom);
    }
    return {
        area: "room",
        roomId: room.id,
        rx: (x - r.x) / Math.max(1, r.w),
        ry: (y - r.y) / Math.max(1, r.h),
        ...(edgeX !== undefined ? { edgeX, offsetX } : {}),
        ...(edgeY !== undefined ? { edgeY, offsetY } : {}),
    };
}
function captureFurnitureAnchor(x, y, layout) {
    for (const room of layout.rooms) {
        const r = room.rect;
        if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) {
            return captureRoomAnchor(x, y, room);
        }
    }
    const h = layout.hallwayRect;
    if (x >= h.x && x <= h.x + h.w && y >= h.y && y <= h.y + h.h) {
        return {
            area: "hallway",
            ox: Math.round(x - h.x),
            oy: Math.round(y - h.y),
        };
    }
    const d = layout.newRoomDoor.rect;
    if (x >= d.x && x <= d.x + d.w && y >= d.y && y <= d.y + d.h) {
        return {
            area: "patio",
            rx: (x - d.x) / Math.max(1, d.w),
            ry: (y - d.y) / Math.max(1, d.h),
        };
    }
    if (x >= h.x && y >= h.y && y <= h.y + h.h) {
        return {
            area: "hallway",
            ox: Math.round(x - h.x),
            oy: Math.round(y - h.y),
        };
    }
    return undefined;
}
function resolveRoomAnchorHome(anchor, room) {
    const r = room.rect;
    const rawX = anchor.edgeX === "left" && anchor.offsetX !== undefined
        ? r.x + anchor.offsetX
        : anchor.edgeX === "right" && anchor.offsetX !== undefined
            ? r.x + r.w - anchor.offsetX
            : r.x + anchor.rx * r.w;
    const rawY = anchor.edgeY === "top" && anchor.offsetY !== undefined
        ? r.y + anchor.offsetY
        : anchor.edgeY === "bottom" && anchor.offsetY !== undefined
            ? r.y + r.h - anchor.offsetY
            : r.y + anchor.ry * r.h;
    return {
        x: Math.round(rawX),
        y: Math.round(rawY),
    };
}
function isBoxClearInRect(cx, cy, hw, hh, bounds, wallMargin, zoneObstacles, zonePad, doorObstacles, placedBoxes, furnPad) {
    const minX = cx - hw;
    const maxX = cx + hw;
    const minY = cy - hh;
    const maxY = cy + hh;
    if (minX < bounds.x + wallMargin ||
        maxX > bounds.x + bounds.w - wallMargin ||
        minY < bounds.y + wallMargin ||
        maxY > bounds.y + bounds.h - wallMargin) {
        return false;
    }
    const box = makeItemBox(cx, cy, hw, hh);
    for (let i = 0; i < zoneObstacles.length; i += 1) {
        if (rectsIntersect(box, zoneObstacles[i], zonePad))
            return false;
    }
    for (let i = 0; i < doorObstacles.length; i += 1) {
        if (rectsIntersect(box, doorObstacles[i], 0))
            return false;
    }
    for (let i = 0; i < placedBoxes.length; i += 1) {
        if (rectsIntersect(box, placedBoxes[i], furnPad))
            return false;
    }
    return true;
}
function findNearestFreeSpot(targetX, targetY, hw, hh, bounds, zoneObstacles, doorObstacles, placedBoxes) {
    const passes = [
        { wallMargin: 6, zonePad: 6, furnPad: 4, checkPlaced: true },
        { wallMargin: 4, zonePad: 2, furnPad: 2, checkPlaced: true },
        { wallMargin: 2, zonePad: 0, furnPad: 0, checkPlaced: false },
    ];
    for (const pass of passes) {
        const minX = Math.ceil(bounds.x + pass.wallMargin + hw);
        const maxX = Math.floor(bounds.x + bounds.w - pass.wallMargin - hw);
        const minY = Math.ceil(bounds.y + pass.wallMargin + hh);
        const maxY = Math.floor(bounds.y + bounds.h - pass.wallMargin - hh);
        if (minX > maxX || minY > maxY)
            continue;
        const activePlaced = pass.checkPlaced ? placedBoxes : [];
        const clampedX = Math.round(Math.max(minX, Math.min(maxX, targetX)));
        const clampedY = Math.round(Math.max(minY, Math.min(maxY, targetY)));
        let bestX = clampedX;
        let bestY = clampedY;
        let bestDistSq = Infinity;
        const tryCandidate = (rawX, rawY) => {
            const cx = Math.round(rawX);
            const cy = Math.round(rawY);
            if (cx < minX || cx > maxX || cy < minY || cy > maxY)
                return;
            const dx = cx - targetX;
            const dy = cy - targetY;
            const dSq = dx * dx + dy * dy;
            if (dSq >= bestDistSq)
                return;
            if (isBoxClearInRect(cx, cy, hw, hh, bounds, pass.wallMargin, zoneObstacles, pass.zonePad, doorObstacles, activePlaced, pass.furnPad)) {
                bestDistSq = dSq;
                bestX = cx;
                bestY = cy;
            }
        };
        tryCandidate(clampedX, clampedY);
        if (bestDistSq === 0) {
            return { x: bestX, y: bestY };
        }
        const pushFromObstacles = (obsList, pad) => {
            for (let i = 0; i < obsList.length; i += 1) {
                const obs = obsList[i];
                const leftX = Math.floor(obs.x - pad - hw);
                const rightX = Math.ceil(obs.x + obs.w + pad + hw);
                const topY = Math.floor(obs.y - pad - hh);
                const botY = Math.ceil(obs.y + obs.h + pad + hh);
                tryCandidate(leftX, clampedY);
                tryCandidate(rightX, clampedY);
                tryCandidate(clampedX, topY);
                tryCandidate(clampedX, botY);
                tryCandidate(leftX, topY);
                tryCandidate(rightX, topY);
                tryCandidate(leftX, botY);
                tryCandidate(rightX, botY);
            }
        };
        pushFromObstacles(zoneObstacles, pass.zonePad);
        pushFromObstacles(doorObstacles, 0);
        if (pass.checkPlaced) {
            pushFromObstacles(activePlaced, pass.furnPad);
        }
        const step = 10;
        for (let y = minY; y <= maxY; y += step) {
            for (let x = minX; x <= maxX; x += step) {
                tryCandidate(x, y);
            }
            tryCandidate(maxX, y);
        }
        for (let x = minX; x <= maxX; x += step) {
            tryCandidate(x, maxY);
        }
        tryCandidate(maxX, maxY);
        if (bestDistSq < Infinity) {
            return { x: bestX, y: bestY };
        }
    }
    return {
        x: Math.round(Math.max(bounds.x + 8, Math.min(bounds.x + bounds.w - 8, targetX))),
        y: Math.round(Math.max(bounds.y + 8, Math.min(bounds.y + bounds.h - 8, targetY))),
    };
}
function addRoomItem(rooms, roomId, item) {
    const items = rooms.get(roomId);
    if (items)
        items.push(item);
    else
        rooms.set(roomId, [item]);
}
function toPersistedThreads(keys) {
    return Array.from(keys, (key) => {
        const sep = key.indexOf(":");
        return { hostId: key.slice(0, sep), threadId: key.slice(sep + 1) };
    });
}
export class HostRegistry {
    #adapters = new Map();
    #directConfigs = new Map();
    #disabledHostIds = new Set();
    #pinnedKeys = new Set();
    #unlockedKeys = new Set();
    #privateKeys = new Set();
    #ownerUserIdByHostId = new Map();
    #furniture = new Map();
    #inactiveRoomFurniture = new Map();
    #archivedRooms = [];
    #roomSlots = new Map();
    #cubicleSeats = new Map();
    #summaries = new Map();
    #threadsByHost = new Map();
    #listeners = new Set();
    #store;
    #pinAllByDefault;
    #hostPresenceFilter = null;
    #lastSnapshotDigest = "";
    #refreshTimer = null;
    constructor(store = null, options) {
        this.#store = store;
        this.#pinAllByDefault = options?.pinAllByDefault ?? false;
        if (store) {
            const data = store.load();
            for (const saved of data.hosts) {
                if (saved.enabled === false) {
                    this.#disabledHostIds.add(saved.id);
                }
                this.#addDirectInternal(saved);
            }
            for (const pin of data.pinnedThreads) {
                this.#pinnedKeys.add(`${pin.hostId}:${pin.threadId}`);
            }
            for (const unlocked of data.unlockedThreads) {
                this.#unlockedKeys.add(`${unlocked.hostId}:${unlocked.threadId}`);
            }
            for (const closed of data.privateThreads) {
                this.#privateKeys.add(`${closed.hostId}:${closed.threadId}`);
            }
            for (const item of data.furniture) {
                if (item.anchor?.area === "room") {
                    addRoomItem(this.#inactiveRoomFurniture, item.anchor.roomId, item);
                }
                else {
                    this.#furniture.set(item.id, item);
                }
            }
            for (const tmpl of data.archivedRooms) {
                if (tmpl.items.length > 0) {
                    this.#archivedRooms.push(tmpl);
                }
            }
            for (const [k, slot] of Object.entries(data.roomSlots)) {
                if (Number.isInteger(slot) && slot >= 0) {
                    this.#roomSlots.set(k, slot);
                }
            }
            for (const [k, seats] of Object.entries(data.cubicleSeats)) {
                this.#cubicleSeats.set(k, seats);
            }
        }
    }
    #persist() {
        if (!this.#store)
            return;
        const roomSlots = {};
        for (const [k, slot] of this.#roomSlots) {
            roomSlots[k] = slot;
        }
        this.#store.save({
            hosts: Array.from(this.#directConfigs.values()).map((h) => ({
                ...h,
                enabled: !this.#disabledHostIds.has(h.id),
            })),
            pinnedThreads: toPersistedThreads(this.#pinnedKeys),
            unlockedThreads: toPersistedThreads(this.#unlockedKeys),
            privateThreads: toPersistedThreads(this.#privateKeys),
            furniture: [...this.#furniture.values(), ...Array.from(this.#inactiveRoomFurniture.values()).flat()],
            archivedRooms: this.#archivedRooms,
            roomSlots,
            cubicleSeats: Object.fromEntries(this.#cubicleSeats),
        });
    }
    getRoomSlots() {
        return this.#roomSlots;
    }
    setRoomSlot(key, slot) {
        if (this.#roomSlots.get(key) === slot)
            return;
        this.#roomSlots.set(key, slot);
        if (this.#roomSlots.size > MAX_REMEMBERED_ROOMS) {
            const oldest = this.#roomSlots.keys().next().value;
            if (oldest && !this.#pinnedKeys.has(oldest)) {
                this.#roomSlots.delete(oldest);
            }
        }
        this.#persist();
    }
    getCubicleSeats() {
        return this.#cubicleSeats;
    }
    #seatThreads(hostId, threads) {
        this.#threadsByHost.set(hostId, threads);
        let hasMoved = false;
        for (const { id, subagents } of threads) {
            if (subagents.length === 0)
                continue;
            const key = `${hostId}:${id}`;
            const previous = this.#cubicleSeats.get(key) ?? [];
            const seats = seatSubagents(previous, subagents);
            hasMoved ||= seats.join() !== previous.join();
            this.#cubicleSeats.delete(key);
            this.#cubicleSeats.set(key, seats);
        }
        if (!hasMoved)
            return;
        for (const key of [...this.#cubicleSeats.keys()].slice(0, -MAX_REMEMBERED_ROOMS)) {
            this.#cubicleSeats.delete(key);
        }
        this.#persist();
    }
    getFurniture() {
        return Array.from(this.#furniture.values());
    }
    getMinHallwayWidth() {
        let minWidth = 0;
        for (const item of this.#furniture.values()) {
            const { hw } = getFurnitureHalfExtents(item.kind, item.rotation);
            if (item.anchor?.area === "hallway") {
                const right = item.anchor.ox + hw + 24;
                if (right > minWidth)
                    minWidth = right;
            }
            else if (!item.anchor &&
                item.x >= HALLWAY_ORIGIN_X &&
                item.y >= HALLWAY_ORIGIN_Y &&
                item.y <= HALLWAY_ORIGIN_Y + HALLWAY_BAND_HEIGHT) {
                const right = item.x - HALLWAY_ORIGIN_X + hw + 24;
                if (right > minWidth)
                    minWidth = right;
            }
        }
        return Math.ceil(minWidth);
    }
    getFurnitureById(id) {
        return this.#furniture.get(id) ?? null;
    }
    getArchivedRooms() {
        return this.#archivedRooms;
    }
    #collectRoomItems(roomRect) {
        const found = [];
        for (const item of this.#furniture.values()) {
            if (item.x >= roomRect.x &&
                item.x <= roomRect.x + roomRect.w &&
                item.y >= roomRect.y &&
                item.y <= roomRect.y + roomRect.h) {
                found.push(item);
            }
        }
        return found;
    }
    #upsertArchiveTemplate(sourceKey, items) {
        if (items.length === 0)
            return;
        const existingIdx = this.#archivedRooms.findIndex((r) => r.sourceKey === sourceKey);
        const entry = { sourceKey, items };
        if (existingIdx !== -1) {
            this.#archivedRooms[existingIdx] = entry;
        }
        else {
            this.#archivedRooms.push(entry);
            if (this.#archivedRooms.length > 32) {
                this.#archivedRooms.shift();
            }
        }
    }
    snapshotCompletedRoomFurniture(sourceKey, roomRect) {
        const inside = this.#collectRoomItems(roomRect);
        if (inside.length === 0)
            return false;
        const items = inside.map((item) => ({
            kind: item.kind,
            rx: Math.round(item.x - roomRect.x),
            ry: Math.round(item.y - roomRect.y),
            rotation: item.rotation,
        }));
        this.#upsertArchiveTemplate(sourceKey, items);
        this.#persist();
        return true;
    }
    archiveAndClearRoomFurniture(sourceKey, roomRect) {
        const inside = this.#collectRoomItems(roomRect);
        if (inside.length === 0)
            return false;
        const items = inside.map((item) => ({
            kind: item.kind,
            rx: Math.round(item.x - roomRect.x),
            ry: Math.round(item.y - roomRect.y),
            rotation: item.rotation,
        }));
        this.#upsertArchiveTemplate(sourceKey, items);
        for (const item of inside) {
            this.#furniture.delete(item.id);
        }
        this.#persist();
        return true;
    }
    populateRoomFromRandomArchive(room, roomZones = []) {
        if (this.#archivedRooms.length === 0)
            return [];
        const roomRect = room.rect;
        if (this.#collectRoomItems(roomRect).length > 0)
            return [];
        const pick = this.#archivedRooms[Math.floor(Math.random() * this.#archivedRooms.length)];
        const created = [];
        const placedBoxes = [];
        const wallMargin = 16;
        const doorClearance = {
            x: room.doorRect.x - 18,
            y: room.doorRect.y - 46,
            w: room.doorRect.w + 36,
            h: room.doorRect.h + 92,
        };
        for (const entry of pick.items) {
            const cx = Math.round(roomRect.x + entry.rx);
            const cy = Math.round(roomRect.y + entry.ry);
            const { hw, hh } = rotatedHalfExtents(entry.kind, entry.rotation);
            const box = { x: cx - hw, y: cy - hh, w: hw * 2, h: hh * 2 };
            if (box.x < roomRect.x + wallMargin ||
                box.x + box.w > roomRect.x + roomRect.w - wallMargin ||
                box.y < roomRect.y + wallMargin ||
                box.y + box.h > roomRect.y + roomRect.h - wallMargin) {
                continue;
            }
            if (rectsIntersect(box, doorClearance, 6)) {
                continue;
            }
            let blocked = false;
            for (const z of roomZones) {
                if (rectsIntersect(box, z.rect, 12)) {
                    blocked = true;
                    break;
                }
            }
            if (blocked)
                continue;
            for (const prev of placedBoxes) {
                if (rectsIntersect(box, prev, 10)) {
                    blocked = true;
                    break;
                }
            }
            if (blocked)
                continue;
            const item = {
                id: `furn-${crypto.randomBytes(4).toString("hex")}`,
                kind: entry.kind,
                x: cx,
                y: cy,
                rotation: entry.rotation,
                lit: true,
                anchor: captureRoomAnchor(cx, cy, room),
            };
            this.#furniture.set(item.id, item);
            created.push(item);
            placedBoxes.push(box);
        }
        if (created.length > 0) {
            this.#persist();
        }
        return created;
    }
    placeFurniture(kind, x, y, rotation, layout) {
        const rx = Math.round(x);
        const ry = Math.round(y);
        const anchor = layout && layout.rooms.length > 0 ? captureFurnitureAnchor(rx, ry, layout) : undefined;
        const item = {
            id: `furn-${crypto.randomBytes(4).toString("hex")}`,
            kind,
            x: rx,
            y: ry,
            rotation,
            lit: true,
            ...(anchor ? { anchor } : {}),
        };
        this.#furniture.set(item.id, item);
        this.#persist();
        return item;
    }
    moveFurniture(id, x, y, rotation, layout) {
        const existing = this.#furniture.get(id);
        if (!existing)
            return null;
        const rx = Math.round(x);
        const ry = Math.round(y);
        const anchor = layout && layout.rooms.length > 0 ? captureFurnitureAnchor(rx, ry, layout) : undefined;
        const updated = {
            id: existing.id,
            kind: existing.kind,
            x: rx,
            y: ry,
            rotation,
            lit: existing.lit,
            ...(existing.track !== undefined ? { track: existing.track } : {}),
            ...(anchor ? { anchor } : {}),
        };
        this.#furniture.set(id, updated);
        this.#persist();
        return updated;
    }
    setFurnitureLit(id, lit) {
        const existing = this.#furniture.get(id);
        if (!existing)
            return null;
        const updated = { ...existing, lit };
        this.#furniture.set(id, updated);
        this.#persist();
        return updated;
    }
    toggleFurnitureLit(id) {
        const existing = this.#furniture.get(id);
        if (!existing)
            return null;
        const updated = { ...existing, lit: !(existing.lit ?? true) };
        this.#furniture.set(id, updated);
        this.#persist();
        return updated;
    }
    setFurnitureTrack(id, track) {
        const existing = this.#furniture.get(id);
        if (!existing)
            return null;
        const updated = track === null
            ? { ...existing, lit: false }
            : { ...existing, lit: true, ...(track ? { track } : {}) };
        this.#furniture.set(id, updated);
        this.#persist();
        return updated;
    }
    removeFurniture(id) {
        const removed = this.#furniture.delete(id);
        if (removed) {
            this.#persist();
        }
        return removed;
    }
    reanchorFurnitureForLayoutShift(prevLayout, nextLayout) {
        const shifts = new Map();
        for (const room of nextLayout.rooms) {
            const returning = this.#inactiveRoomFurniture.get(room.id);
            if (!returning)
                continue;
            for (const item of returning)
                this.#furniture.set(item.id, item);
            this.#inactiveRoomFurniture.delete(room.id);
        }
        if (this.#furniture.size === 0)
            return shifts;
        let anchorsChanged = false;
        if (nextLayout.rooms.length > 0 || prevLayout.rooms.length > 0) {
            const anchorSource = prevLayout.rooms.length > 0 ? prevLayout : nextLayout;
            for (const [id, item] of this.#furniture) {
                if (!item.anchor) {
                    const captured = captureFurnitureAnchor(item.x, item.y, anchorSource) ??
                        (anchorSource !== nextLayout ? captureFurnitureAnchor(item.x, item.y, nextLayout) : undefined);
                    if (captured) {
                        this.#furniture.set(id, { ...item, anchor: captured });
                        anchorsChanged = true;
                    }
                }
            }
        }
        const nextRoomIds = new Set(nextLayout.rooms.map((room) => room.id));
        const nextZonesByRoomId = new Map();
        for (const z of nextLayout.zones) {
            if (!z.roomId)
                continue;
            let list = nextZonesByRoomId.get(z.roomId);
            if (!list) {
                list = [];
                nextZonesByRoomId.set(z.roomId, list);
            }
            list.push(z);
        }
        const roomItemsById = new Map();
        const hallwayItems = [];
        const patioItems = [];
        for (const item of this.#furniture.values()) {
            if (!item.anchor)
                continue;
            if (item.anchor.area === "room") {
                const { roomId } = item.anchor;
                if (nextRoomIds.has(roomId)) {
                    addRoomItem(roomItemsById, roomId, item);
                }
                else {
                    this.#furniture.delete(item.id);
                    addRoomItem(this.#inactiveRoomFurniture, roomId, item);
                }
            }
            else if (item.anchor.area === "hallway") {
                hallwayItems.push(item);
            }
            else {
                patioItems.push(item);
            }
        }
        const applyShift = (item, nx, ny) => {
            if (nx !== item.x || ny !== item.y) {
                shifts.set(item.id, { dx: nx - item.x, dy: ny - item.y });
                this.#furniture.set(item.id, { ...item, x: nx, y: ny });
            }
        };
        for (const nextRoom of nextLayout.rooms) {
            const items = roomItemsById.get(nextRoom.id);
            if (!items || items.length === 0)
                continue;
            const nr = nextRoom.rect;
            const nextZones = nextZonesByRoomId.get(nextRoom.id) ?? [];
            const zoneRects = nextZones.map((z) => z.rect);
            const doorObstacles = [roomDoorClearanceRect(nextRoom)];
            const placedBoxes = [];
            const blockedEntries = [];
            for (const item of items) {
                const anchor = item.anchor;
                if (!anchor || anchor.area !== "room")
                    continue;
                const { hw, hh } = getFurnitureHalfExtents(item.kind, item.rotation);
                const home = resolveRoomAnchorHome(anchor, nextRoom);
                const box = makeItemBox(home.x, home.y, hw, hh);
                const hitsZone = zoneRects.some((zr) => rectsIntersect(box, zr, 4));
                const hitsDoor = doorObstacles.some((dr) => rectsIntersect(box, dr, 0));
                const hitsPlaced = placedBoxes.some((pb) => rectsIntersect(box, pb, 0));
                const outOfWalls = home.x - hw < nr.x + 4 ||
                    home.x + hw > nr.x + nr.w - 4 ||
                    home.y - hh < nr.y + 4 ||
                    home.y + hh > nr.y + nr.h - 4;
                if (!hitsZone && !hitsDoor && !hitsPlaced && !outOfWalls) {
                    placedBoxes.push(box);
                    applyShift(item, home.x, home.y);
                }
                else {
                    blockedEntries.push({ item, tx: home.x, ty: home.y, hw, hh });
                }
            }
            for (const entry of blockedEntries) {
                const free = findNearestFreeSpot(entry.tx, entry.ty, entry.hw, entry.hh, nr, zoneRects, doorObstacles, placedBoxes);
                placedBoxes.push(makeItemBox(free.x, free.y, entry.hw, entry.hh));
                applyShift(entry.item, free.x, free.y);
            }
        }
        if (hallwayItems.length > 0) {
            const nh = nextLayout.hallwayRect;
            const nextHallObstacles = hallwayObstacleRects(nextLayout);
            const hallPlaced = [];
            const hallBlocked = [];
            for (const item of hallwayItems) {
                const anchor = item.anchor;
                if (!anchor || anchor.area !== "hallway")
                    continue;
                const { hw, hh } = getFurnitureHalfExtents(item.kind, item.rotation);
                const tx = Math.round(nh.x + anchor.ox);
                const ty = Math.round(nh.y + anchor.oy);
                const nextBox = makeItemBox(tx, ty, hw, hh);
                const outOfHall = tx - hw < nh.x + 2 ||
                    tx + hw > nh.x + nh.w - 2 ||
                    ty - hh < nh.y + 2 ||
                    ty + hh > nh.y + nh.h - 2;
                const blockedByObstacle = nextHallObstacles.some((obs) => rectsIntersect(nextBox, obs, 0));
                const hitsPlaced = hallPlaced.some((pb) => rectsIntersect(nextBox, pb, 0));
                if (!outOfHall && !blockedByObstacle && !hitsPlaced) {
                    hallPlaced.push(nextBox);
                    applyShift(item, tx, ty);
                }
                else {
                    hallBlocked.push({ item, tx, ty, hw, hh });
                }
            }
            for (const entry of hallBlocked) {
                const free = findNearestFreeSpot(entry.tx, entry.ty, entry.hw, entry.hh, nh, [], nextHallObstacles, hallPlaced);
                hallPlaced.push(makeItemBox(free.x, free.y, entry.hw, entry.hh));
                applyShift(entry.item, free.x, free.y);
            }
        }
        if (patioItems.length > 0) {
            const nd = nextLayout.newRoomDoor.rect;
            const patioPlaced = [];
            const patioBlocked = [];
            for (const item of patioItems) {
                const anchor = item.anchor;
                if (!anchor || anchor.area !== "patio")
                    continue;
                const { hw, hh } = getFurnitureHalfExtents(item.kind, item.rotation);
                const tx = Math.round(nd.x + anchor.rx * nd.w);
                const ty = Math.round(nd.y + anchor.ry * nd.h);
                const box = makeItemBox(tx, ty, hw, hh);
                const outOfPatio = tx < nd.x + 6 || tx > nd.x + nd.w - 6 || ty < nd.y + 6 || ty > nd.y + nd.h - 6;
                if (!outOfPatio && !patioPlaced.some((pb) => rectsIntersect(box, pb, 0))) {
                    patioPlaced.push(box);
                    applyShift(item, tx, ty);
                }
                else {
                    patioBlocked.push({ item, tx, ty, hw, hh });
                }
            }
            for (const entry of patioBlocked) {
                const free = findNearestFreeSpot(entry.tx, entry.ty, entry.hw, entry.hh, nd, [], [], patioPlaced);
                patioPlaced.push(makeItemBox(free.x, free.y, entry.hw, entry.hh));
                applyShift(entry.item, free.x, free.y);
            }
        }
        if (shifts.size > 0 || anchorsChanged) {
            this.#persist();
        }
        return shifts;
    }
    pinThread(hostId, threadId) {
        const key = `${hostId}:${threadId}`;
        const wasPrivate = this.#privateKeys.delete(key);
        if (this.#pinnedKeys.has(key) && !wasPrivate)
            return;
        this.#pinnedKeys.add(key);
        this.#persist();
        this.#emitChangeIfNeeded();
    }
    pinPrivateThread(hostId, threadId) {
        const key = `${hostId}:${threadId}`;
        if (this.#pinnedKeys.has(key))
            return;
        this.#privateKeys.add(key);
        this.#pinnedKeys.add(key);
        this.#persist();
        this.#emitChangeIfNeeded();
    }
    unpinThread(hostId, threadId) {
        const key = `${hostId}:${threadId}`;
        this.#unlockedKeys.delete(key);
        this.#privateKeys.delete(key);
        if (!this.#pinnedKeys.delete(key))
            return;
        this.#persist();
        this.#emitChangeIfNeeded();
    }
    isRoomUnlocked(hostId, threadId) {
        return this.#unlockedKeys.has(`${hostId}:${threadId}`);
    }
    setRoomUnlocked(hostId, threadId, unlocked) {
        const key = `${hostId}:${threadId}`;
        const changed = unlocked ? !this.#unlockedKeys.has(key) : this.#unlockedKeys.has(key);
        if (!changed)
            return;
        if (unlocked) {
            this.#unlockedKeys.add(key);
            this.#privateKeys.delete(key);
        }
        else {
            this.#unlockedKeys.delete(key);
        }
        this.#persist();
        this.#emitChangeIfNeeded();
    }
    getUnlockedKeys() {
        return this.#unlockedKeys;
    }
    getPrivateKeys() {
        return this.#privateKeys;
    }
    isHostOwner(hostId, avatarId, avatarName) {
        const adapter = this.#adapters.get(hostId);
        if (!adapter)
            return false;
        const ownerUserId = this.#ownerUserIdByHostId.get(hostId) ?? null;
        if (ownerUserId) {
            return ownerUserId === avatarId;
        }
        const cleanName = avatarName.trim().toLowerCase();
        return cleanName.length > 0 && adapter.ownerName.trim().toLowerCase() === cleanName;
    }
    getOwnedHostIds(avatarId, avatarName) {
        const owned = [];
        for (const hostId of this.#adapters.keys()) {
            if (this.isHostOwner(hostId, avatarId, avatarName)) {
                owned.push(hostId);
            }
        }
        return owned;
    }
    unpinThreadsForHost(hostId) {
        const removed = [];
        const prefix = `${hostId}:`;
        for (const key of Array.from(this.#pinnedKeys)) {
            if (key.startsWith(prefix)) {
                this.#pinnedKeys.delete(key);
                this.#unlockedKeys.delete(key);
                this.#privateKeys.delete(key);
                removed.push(key.slice(prefix.length));
            }
        }
        if (removed.length > 0) {
            this.#persist();
            this.#emitChangeIfNeeded();
        }
        return removed;
    }
    isThreadPinned(hostId, threadId) {
        if (this.#pinAllByDefault)
            return true;
        return this.#pinnedKeys.has(`${hostId}:${threadId}`);
    }
    #addDirectInternal(cfg) {
        const adapter = new LiveT3HostAdapter({
            id: cfg.id,
            name: cfg.name,
            ownerName: cfg.ownerName,
            mode: "direct",
            transport: new DirectT3Transport(cfg.baseUrl, cfg.token, cfg.mcpToken),
        });
        this.#adapters.set(cfg.id, adapter);
        this.#directConfigs.set(cfg.id, cfg);
        this.#ownerUserIdByHostId.set(cfg.id, cfg.ownerUserId ?? null);
    }
    setHostPresenceFilter(filter) {
        this.#hostPresenceFilter = filter;
        this.#emitChangeIfNeeded();
    }
    isHostPresent(hostId) {
        if (!this.#hostPresenceFilter)
            return true;
        return this.#hostPresenceFilter(hostId);
    }
    notifyPresenceChanged() {
        this.#emitChangeIfNeeded();
    }
    onChange(listener) {
        this.#listeners.add(listener);
        return () => this.#listeners.delete(listener);
    }
    #emitChangeIfNeeded() {
        const visible = this.getVisibleThreads().map((t) => ({
            id: t.id,
            hostId: t.hostId,
            title: t.title,
            status: t.status,
            projectName: t.projectName,
            subagents: t.subagents.map((s) => ({
                id: s.id,
                title: s.title,
                status: s.status,
                childThreadId: s.childThreadId,
            })),
        }));
        const presentHostIds = Array.from(this.#adapters.keys())
            .filter((id) => this.isHostPresent(id))
            .sort();
        const availableIds = this.getAllThreads().map((t) => `${t.hostId}:${t.id}:${t.title}`);
        const digest = JSON.stringify({
            summaries: this.getHostSummaries(),
            disabled: Array.from(this.#disabledHostIds).sort(),
            presentHostIds,
            pinned: Array.from(this.#pinnedKeys).sort(),
            unlocked: Array.from(this.#unlockedKeys).sort(),
            private: Array.from(this.#privateKeys).sort(),
            visible,
            availableIds,
        });
        if (digest === this.#lastSnapshotDigest) {
            return;
        }
        this.#lastSnapshotDigest = digest;
        for (const listener of this.#listeners) {
            listener();
        }
    }
    enableDemoHost() {
        const demo = new DemoT3HostAdapter();
        this.#adapters.set(demo.id, demo);
    }
    #hasPinnedThreadsForHost(hostId) {
        const prefix = `${hostId}:`;
        for (const key of this.#pinnedKeys) {
            if (key.startsWith(prefix)) {
                return true;
            }
        }
        return false;
    }
    registerDirectHost(options) {
        const normalizedBase = options.baseUrl.replace(/\/+$/, "");
        for (const existing of Array.from(this.#directConfigs.values())) {
            const sameOwner = existing.ownerUserId && options.ownerUserId
                ? existing.ownerUserId === options.ownerUserId
                : !existing.ownerUserId &&
                    existing.ownerName.trim().toLowerCase() === options.ownerName.trim().toLowerCase();
            if (!sameOwner)
                continue;
            const isSameUrl = existing.baseUrl === normalizedBase;
            const summary = this.#summaries.get(existing.id);
            const isDeadDuplicate = !isSameUrl &&
                !this.#disabledHostIds.has(existing.id) &&
                summary !== undefined &&
                (!summary.connected || summary.lastError !== null) &&
                !this.#hasPinnedThreadsForHost(existing.id);
            if (isSameUrl || isDeadDuplicate) {
                this.#adapters.delete(existing.id);
                this.#directConfigs.delete(existing.id);
                this.#disabledHostIds.delete(existing.id);
                this.#ownerUserIdByHostId.delete(existing.id);
                this.#summaries.delete(existing.id);
                this.#threadsByHost.delete(existing.id);
            }
        }
        const id = `direct-${crypto.randomBytes(4).toString("hex")}`;
        this.#addDirectInternal({
            id,
            name: options.name,
            ownerName: options.ownerName,
            ownerUserId: options.ownerUserId ?? null,
            baseUrl: normalizedBase,
            token: options.token,
            mcpToken: options.mcpToken ?? null,
        });
        this.#persist();
        return id;
    }
    registerTunnelHost(options) {
        const adapter = new LiveT3HostAdapter({
            id: options.id,
            name: options.name,
            ownerName: options.ownerName,
            mode: "tunnel",
            transport: options.transport,
        });
        this.#adapters.set(options.id, adapter);
        this.#ownerUserIdByHostId.set(options.id, options.ownerUserId ?? null);
    }
    removeHost(hostId) {
        const existed = this.#adapters.delete(hostId);
        const removedDirect = this.#directConfigs.delete(hostId);
        this.#ownerUserIdByHostId.delete(hostId);
        this.#summaries.delete(hostId);
        this.#threadsByHost.delete(hostId);
        if (removedDirect) {
            this.#persist();
        }
        if (existed) {
            this.#emitChangeIfNeeded();
        }
        return existed;
    }
    getDirectHostConfig(hostId) {
        return this.#directConfigs.get(hostId) ?? null;
    }
    findDirectHostForOwner(ownerUserId, ownerName) {
        const ownerLower = ownerName.trim().toLowerCase();
        let fallback = null;
        for (const cfg of this.#directConfigs.values()) {
            if (this.#disabledHostIds.has(cfg.id))
                continue;
            const sameOwner = (ownerUserId && cfg.ownerUserId && cfg.ownerUserId === ownerUserId) ||
                cfg.ownerName.trim().toLowerCase() === ownerLower;
            if (sameOwner) {
                return cfg;
            }
            if (!fallback) {
                fallback = cfg;
            }
        }
        return this.#directConfigs.size === 1 ? fallback : null;
    }
    upgradeDirectHostCredentials(hostId, options) {
        const existing = this.#directConfigs.get(hostId);
        if (!existing)
            return false;
        const updated = {
            ...existing,
            token: options.token,
            mcpToken: options.mcpToken ?? existing.mcpToken ?? null,
        };
        this.#addDirectInternal(updated);
        this.#persist();
        return true;
    }
    getAdapter(hostId) {
        return this.#adapters.get(hostId) ?? null;
    }
    async setHostEnabled(hostId, enabled) {
        if (!this.#adapters.has(hostId))
            return false;
        if (enabled) {
            this.#disabledHostIds.delete(hostId);
        }
        else {
            this.#disabledHostIds.add(hostId);
        }
        this.#persist();
        if (enabled) {
            await this.refreshHost(hostId);
        }
        else {
            this.#emitChangeIfNeeded();
        }
        return true;
    }
    isHostEnabled(hostId) {
        return !this.#disabledHostIds.has(hostId);
    }
    getHostSummaries() {
        return Array.from(this.#summaries.values()).map((summary) => ({
            ...summary,
            ownerUserId: this.#ownerUserIdByHostId.get(summary.id) ?? null,
            enabled: !this.#disabledHostIds.has(summary.id),
            connected: !this.#disabledHostIds.has(summary.id) && summary.connected,
        }));
    }
    getAllRawThreads() {
        const all = [];
        for (const list of this.#threadsByHost.values()) {
            for (const thread of list) {
                all.push(thread);
            }
        }
        return all;
    }
    getAllThreads() {
        const all = [];
        for (const list of this.#threadsByHost.values()) {
            for (const thread of list) {
                if (isVakhterThreadTitle(thread.title))
                    continue;
                all.push(thread);
            }
        }
        return all;
    }
    getVisibleThreads() {
        if (this.#pinAllByDefault) {
            return this.getAllThreads().filter((t) => this.isHostPresent(t.hostId));
        }
        const visible = [];
        for (const thread of this.getAllThreads()) {
            if (!this.isHostPresent(thread.hostId))
                continue;
            if (this.#pinnedKeys.has(`${thread.hostId}:${thread.id}`)) {
                visible.push(thread);
            }
        }
        return visible;
    }
    resolveVoiceHost(preferredHostId, fallbackHostId) {
        const candidates = [preferredHostId, fallbackHostId].filter((id) => id !== null && id.length > 0);
        for (const id of candidates) {
            const adapter = this.#adapters.get(id);
            const summary = this.#summaries.get(id);
            if (adapter && !this.#disabledHostIds.has(id) && summary?.connected && summary.speechAvailable) {
                return adapter;
            }
        }
        for (const [id, adapter] of this.#adapters) {
            const summary = this.#summaries.get(id);
            if (!this.#disabledHostIds.has(id) && summary?.connected && summary.speechAvailable) {
                return adapter;
            }
        }
        for (const id of candidates) {
            const adapter = this.#adapters.get(id);
            const summary = this.#summaries.get(id);
            if (adapter && !this.#disabledHostIds.has(id) && summary?.connected) {
                return adapter;
            }
        }
        for (const [id, adapter] of this.#adapters) {
            const summary = this.#summaries.get(id);
            if (!this.#disabledHostIds.has(id) && summary?.connected) {
                return adapter;
            }
        }
        return null;
    }
    getHostsWithThreads() {
        return Array.from(this.#threadsByHost, ([id, threads]) => ({
            summary: this.#summaries.get(id),
            threads,
        }));
    }
    restoreHosts(saved) {
        for (const { summary, threads } of saved) {
            if (!this.#adapters.has(summary.id) || this.#threadsByHost.has(summary.id))
                continue;
            this.#summaries.set(summary.id, summary);
            this.#seatThreads(summary.id, threads);
        }
        this.#emitChangeIfNeeded();
    }
    async refreshHost(hostId) {
        const adapter = this.#adapters.get(hostId);
        if (!adapter || this.#disabledHostIds.has(hostId))
            return;
        const { summary, threads } = await adapter.refresh();
        this.#summaries.set(hostId, summary);
        this.#seatThreads(hostId, threads);
        this.#emitChangeIfNeeded();
    }
    async refreshAll() {
        const entries = Array.from(this.#adapters.entries());
        await Promise.all(entries.map(async ([id, adapter]) => {
            if (this.#disabledHostIds.has(id)) {
                if (!this.#summaries.has(id)) {
                    this.#summaries.set(id, {
                        id: adapter.id,
                        name: adapter.name,
                        ownerName: adapter.ownerName,
                        mode: adapter.mode,
                        connected: false,
                        enabled: false,
                        speechAvailable: false,
                        ttsAvailable: false,
                        projects: [],
                        providers: [],
                        threadsCount: 0,
                        lastError: null,
                    });
                }
                return;
            }
            const { summary, threads } = await adapter.refresh();
            this.#summaries.set(id, summary);
            this.#seatThreads(id, threads);
        }));
        this.#emitChangeIfNeeded();
    }
    startPolling(intervalMs = 4000) {
        if (this.#refreshTimer)
            return;
        let isRefreshing = false;
        this.#refreshTimer = setInterval(() => {
            if (isRefreshing)
                return;
            isRefreshing = true;
            void this.refreshAll().finally(() => (isRefreshing = false));
        }, intervalMs);
    }
    stopPolling() {
        if (this.#refreshTimer) {
            clearInterval(this.#refreshTimer);
            this.#refreshTimer = null;
        }
    }
}
