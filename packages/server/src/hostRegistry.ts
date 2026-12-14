import crypto from "node:crypto";
import {
  getFurnitureHalfExtents,
  getVakhterBoothRect,
  type FurnitureKind,
  type OfficeLayout,
  type OfficeRoom,
  type OfficeZone,
  type PlacedFurniture,
  type Rect,
  type T3HostSummary,
  type T3ThreadSummary,
} from "@t3-office/protocol";
import {
  DemoT3HostAdapter,
  DirectT3Transport,
  LiveT3HostAdapter,
  type T3HostAdapter,
  type T3Transport,
} from "@t3-office/t3-bridge";
import type {
  ArchivedFurnitureItem,
  ArchivedRoomTemplate,
  HostStore,
  PersistedDirectHost,
  PersistedPinnedThread,
} from "./hostStore.ts";

const SERVER_FURNITURE_FOOTPRINTS: Record<
  FurnitureKind,
  { readonly w: number; readonly h: number }
> = {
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
};

function rotatedHalfExtents(kind: FurnitureKind, rotation: number): { hw: number; hh: number } {
  const fp = SERVER_FURNITURE_FOOTPRINTS[kind];
  const c = Math.abs(Math.cos(rotation));
  const s = Math.abs(Math.sin(rotation));
  return {
    hw: (fp.w * c + fp.h * s) / 2,
    hh: (fp.w * s + fp.h * c) / 2,
  };
}

function rectsIntersect(a: Rect, b: Rect, pad = 0): boolean {
  return (
    a.x < b.x + b.w + pad &&
    a.x + a.w + pad > b.x &&
    a.y < b.y + b.h + pad &&
    a.y + a.h + pad > b.y
  );
}

function makeItemBox(cx: number, cy: number, hw: number, hh: number): Rect {
  return { x: cx - hw, y: cy - hh, w: hw * 2, h: hh * 2 };
}

function roomDoorClearanceRect(room: OfficeRoom): Rect {
  const doorOnBottom = room.doorRect.y > room.rect.y + room.rect.h / 2;
  const doorLineY = doorOnBottom ? room.rect.y + room.rect.h : room.rect.y;
  return {
    x: room.doorRect.x - 16,
    y: doorOnBottom ? doorLineY - 52 : doorLineY - 8,
    w: room.doorRect.w + 32,
    h: 60,
  };
}

function hallwayObstacleRects(layout: OfficeLayout): Rect[] {
  const h = layout.hallwayRect;
  const obstacles: Rect[] = [];
  const booth = getVakhterBoothRect(h);
  obstacles.push({
    x: booth.x - 6,
    y: booth.y - 6,
    w: booth.w + 12,
    h: booth.h + 12,
  });
  for (const room of layout.rooms) {
    const dr = room.doorRect;
    const doorOnBottom = dr.y > room.rect.y + room.rect.h / 2;
    obstacles.push({
      x: dr.x - 16,
      y: doorOnBottom ? h.y : h.y + h.h - 48,
      w: dr.w + 32,
      h: 48,
    });
  }
  obstacles.push({
    x: h.x + h.w / 2 - 48,
    y: h.y + h.h - 42,
    w: 96,
    h: 48,
  });
  return obstacles;
}

function roomZonesUnchanged(
  prevRoom: OfficeRoom,
  nextRoom: OfficeRoom,
  prevZones: readonly OfficeZone[],
  nextZones: readonly OfficeZone[],
): boolean {
  if (prevZones.length !== nextZones.length) return false;
  const nextById = new Map(nextZones.map((z) => [z.id, z]));
  for (const pz of prevZones) {
    const nz = nextById.get(pz.id);
    if (!nz) return false;
    if (
      pz.rect.x - prevRoom.rect.x !== nz.rect.x - nextRoom.rect.x ||
      pz.rect.y - prevRoom.rect.y !== nz.rect.y - nextRoom.rect.y ||
      pz.rect.w !== nz.rect.w ||
      pz.rect.h !== nz.rect.h
    ) {
      return false;
    }
  }
  return true;
}

function isBoxClearInRect(
  cx: number,
  cy: number,
  hw: number,
  hh: number,
  bounds: Rect,
  wallMargin: number,
  zoneObstacles: readonly Rect[],
  zonePad: number,
  doorObstacles: readonly Rect[],
  placedBoxes: readonly Rect[],
  furnPad: number,
): boolean {
  const minX = cx - hw;
  const maxX = cx + hw;
  const minY = cy - hh;
  const maxY = cy + hh;
  if (
    minX < bounds.x + wallMargin ||
    maxX > bounds.x + bounds.w - wallMargin ||
    minY < bounds.y + wallMargin ||
    maxY > bounds.y + bounds.h - wallMargin
  ) {
    return false;
  }
  const box = makeItemBox(cx, cy, hw, hh);
  for (let i = 0; i < zoneObstacles.length; i += 1) {
    if (rectsIntersect(box, zoneObstacles[i]!, zonePad)) return false;
  }
  for (let i = 0; i < doorObstacles.length; i += 1) {
    if (rectsIntersect(box, doorObstacles[i]!, 0)) return false;
  }
  for (let i = 0; i < placedBoxes.length; i += 1) {
    if (rectsIntersect(box, placedBoxes[i]!, furnPad)) return false;
  }
  return true;
}

function findNearestFreeSpot(
  targetX: number,
  targetY: number,
  hw: number,
  hh: number,
  bounds: Rect,
  zoneObstacles: readonly Rect[],
  doorObstacles: readonly Rect[],
  placedBoxes: readonly Rect[],
): { readonly x: number; readonly y: number } {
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
    if (minX > maxX || minY > maxY) continue;

    const activePlaced = pass.checkPlaced ? placedBoxes : [];
    const clampedX = Math.round(Math.max(minX, Math.min(maxX, targetX)));
    const clampedY = Math.round(Math.max(minY, Math.min(maxY, targetY)));
    let bestX = clampedX;
    let bestY = clampedY;
    let bestDistSq = Infinity;

    const tryCandidate = (rawX: number, rawY: number) => {
      const cx = Math.round(rawX);
      const cy = Math.round(rawY);
      if (cx < minX || cx > maxX || cy < minY || cy > maxY) return;
      const dx = cx - targetX;
      const dy = cy - targetY;
      const dSq = dx * dx + dy * dy;
      if (dSq >= bestDistSq) return;
      if (
        isBoxClearInRect(
          cx,
          cy,
          hw,
          hh,
          bounds,
          pass.wallMargin,
          zoneObstacles,
          pass.zonePad,
          doorObstacles,
          activePlaced,
          pass.furnPad,
        )
      ) {
        bestDistSq = dSq;
        bestX = cx;
        bestY = cy;
      }
    };

    tryCandidate(clampedX, clampedY);
    if (bestDistSq === 0) {
      return { x: bestX, y: bestY };
    }

    const pushFromObstacles = (obsList: readonly Rect[], pad: number) => {
      for (let i = 0; i < obsList.length; i += 1) {
        const obs = obsList[i]!;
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

export class HostRegistry {
  readonly #adapters = new Map<string, T3HostAdapter>();
  readonly #directConfigs = new Map<string, PersistedDirectHost>();
  readonly #disabledHostIds = new Set<string>();
  readonly #pinnedKeys = new Set<string>();
  readonly #unlockedKeys = new Set<string>();
  readonly #ownerUserIdByHostId = new Map<string, string | null>();
  readonly #furniture = new Map<string, PlacedFurniture>();
  readonly #archivedRooms: ArchivedRoomTemplate[] = [];
  readonly #roomSlots = new Map<string, number>();
  readonly #summaries = new Map<string, T3HostSummary>();
  readonly #threadsByHost = new Map<string, T3ThreadSummary[]>();
  readonly #listeners = new Set<() => void>();
  readonly #store: HostStore | null;
  readonly #pinAllByDefault: boolean;
  #lastSnapshotDigest = "";
  #refreshTimer: ReturnType<typeof setInterval> | null = null;

  constructor(store: HostStore | null = null, options?: { pinAllByDefault?: boolean }) {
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
      for (const item of data.furniture) {
        this.#furniture.set(item.id, item);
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
    }
  }

  #persist(): void {
    if (!this.#store) return;
    const pinnedThreads: PersistedPinnedThread[] = [];
    for (const key of this.#pinnedKeys) {
      const sep = key.indexOf(":");
      if (sep !== -1) {
        pinnedThreads.push({
          hostId: key.slice(0, sep),
          threadId: key.slice(sep + 1),
        });
      }
    }
    const unlockedThreads: PersistedPinnedThread[] = [];
    for (const key of this.#unlockedKeys) {
      const sep = key.indexOf(":");
      if (sep !== -1) {
        unlockedThreads.push({
          hostId: key.slice(0, sep),
          threadId: key.slice(sep + 1),
        });
      }
    }
    const roomSlots: Record<string, number> = {};
    for (const [k, slot] of this.#roomSlots) {
      roomSlots[k] = slot;
    }
    this.#store.save({
      hosts: Array.from(this.#directConfigs.values()).map((h) => ({
        ...h,
        enabled: !this.#disabledHostIds.has(h.id),
      })),
      pinnedThreads,
      unlockedThreads,
      furniture: Array.from(this.#furniture.values()),
      archivedRooms: this.#archivedRooms,
      roomSlots,
    });
  }

  getRoomSlots(): ReadonlyMap<string, number> {
    return this.#roomSlots;
  }

  setRoomSlot(key: string, slot: number): void {
    if (this.#roomSlots.get(key) === slot) return;
    this.#roomSlots.set(key, slot);
    if (this.#roomSlots.size > 200) {
      const oldest = this.#roomSlots.keys().next().value;
      if (oldest && !this.#pinnedKeys.has(oldest)) {
        this.#roomSlots.delete(oldest);
      }
    }
    this.#persist();
  }

  getFurniture(): PlacedFurniture[] {
    return Array.from(this.#furniture.values());
  }

  getFurnitureById(id: string): PlacedFurniture | null {
    return this.#furniture.get(id) ?? null;
  }

  getArchivedRooms(): readonly ArchivedRoomTemplate[] {
    return this.#archivedRooms;
  }

  #collectRoomItems(roomRect: Rect): PlacedFurniture[] {
    const found: PlacedFurniture[] = [];
    for (const item of this.#furniture.values()) {
      if (
        item.x >= roomRect.x &&
        item.x <= roomRect.x + roomRect.w &&
        item.y >= roomRect.y &&
        item.y <= roomRect.y + roomRect.h
      ) {
        found.push(item);
      }
    }
    return found;
  }

  #upsertArchiveTemplate(sourceKey: string, items: ArchivedFurnitureItem[]): void {
    if (items.length === 0) return;
    const existingIdx = this.#archivedRooms.findIndex((r) => r.sourceKey === sourceKey);
    const entry: ArchivedRoomTemplate = { sourceKey, items };
    if (existingIdx !== -1) {
      this.#archivedRooms[existingIdx] = entry;
    } else {
      this.#archivedRooms.push(entry);
      if (this.#archivedRooms.length > 32) {
        this.#archivedRooms.shift();
      }
    }
  }

  snapshotCompletedRoomFurniture(sourceKey: string, roomRect: Rect): boolean {
    const inside = this.#collectRoomItems(roomRect);
    if (inside.length === 0) return false;
    const items: ArchivedFurnitureItem[] = inside.map((item) => ({
      kind: item.kind,
      rx: Math.round(item.x - roomRect.x),
      ry: Math.round(item.y - roomRect.y),
      rotation: item.rotation,
    }));
    this.#upsertArchiveTemplate(sourceKey, items);
    this.#persist();
    return true;
  }

  archiveAndClearRoomFurniture(sourceKey: string, roomRect: Rect): boolean {
    const inside = this.#collectRoomItems(roomRect);
    if (inside.length === 0) return false;
    const items: ArchivedFurnitureItem[] = inside.map((item) => ({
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

  populateRoomFromRandomArchive(
    room: OfficeRoom,
    roomZones: readonly OfficeZone[] = [],
  ): PlacedFurniture[] {
    if (this.#archivedRooms.length === 0) return [];
    const roomRect = room.rect;
    if (this.#collectRoomItems(roomRect).length > 0) return [];
    const pick = this.#archivedRooms[Math.floor(Math.random() * this.#archivedRooms.length)]!;
    const created: PlacedFurniture[] = [];
    const placedBoxes: Rect[] = [];
    const wallMargin = 16;
    const doorClearance: Rect = {
      x: room.doorRect.x - 18,
      y: room.doorRect.y - 46,
      w: room.doorRect.w + 36,
      h: room.doorRect.h + 92,
    };

    for (const entry of pick.items) {
      const cx = Math.round(roomRect.x + entry.rx);
      const cy = Math.round(roomRect.y + entry.ry);
      const { hw, hh } = rotatedHalfExtents(entry.kind, entry.rotation);
      const box: Rect = { x: cx - hw, y: cy - hh, w: hw * 2, h: hh * 2 };

      if (
        box.x < roomRect.x + wallMargin ||
        box.x + box.w > roomRect.x + roomRect.w - wallMargin ||
        box.y < roomRect.y + wallMargin ||
        box.y + box.h > roomRect.y + roomRect.h - wallMargin
      ) {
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
      if (blocked) continue;
      for (const prev of placedBoxes) {
        if (rectsIntersect(box, prev, 10)) {
          blocked = true;
          break;
        }
      }
      if (blocked) continue;

      const item: PlacedFurniture = {
        id: `furn-${crypto.randomBytes(4).toString("hex")}`,
        kind: entry.kind,
        x: cx,
        y: cy,
        rotation: entry.rotation,
        lit: true,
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

  placeFurniture(kind: FurnitureKind, x: number, y: number, rotation: number): PlacedFurniture {
    const item: PlacedFurniture = {
      id: `furn-${crypto.randomBytes(4).toString("hex")}`,
      kind,
      x: Math.round(x),
      y: Math.round(y),
      rotation,
      lit: true,
    };
    this.#furniture.set(item.id, item);
    this.#persist();
    return item;
  }

  toggleFurnitureLit(id: string): PlacedFurniture | null {
    const existing = this.#furniture.get(id);
    if (!existing) return null;
    const updated: PlacedFurniture = { ...existing, lit: !(existing.lit ?? true) };
    this.#furniture.set(id, updated);
    this.#persist();
    return updated;
  }

  removeFurniture(id: string): boolean {
    const removed = this.#furniture.delete(id);
    if (removed) {
      this.#persist();
    }
    return removed;
  }

  reanchorFurnitureForLayoutShift(
    prevLayout: OfficeLayout,
    nextLayout: OfficeLayout,
  ): Map<string, { readonly dx: number; readonly dy: number }> {
    const shifts = new Map<string, { readonly dx: number; readonly dy: number }>();
    if (prevLayout.rooms.length === 0 || this.#furniture.size === 0) return shifts;

    const nextRoomById = new Map(nextLayout.rooms.map((r) => [r.id, r]));
    const prevZonesByRoomId = new Map<string, OfficeZone[]>();
    for (const z of prevLayout.zones) {
      if (!z.roomId) continue;
      let list = prevZonesByRoomId.get(z.roomId);
      if (!list) {
        list = [];
        prevZonesByRoomId.set(z.roomId, list);
      }
      list.push(z);
    }
    const nextZonesByRoomId = new Map<string, OfficeZone[]>();
    for (const z of nextLayout.zones) {
      if (!z.roomId) continue;
      let list = nextZonesByRoomId.get(z.roomId);
      if (!list) {
        list = [];
        nextZonesByRoomId.set(z.roomId, list);
      }
      list.push(z);
    }

    const roomItemsById = new Map<string, PlacedFurniture[]>();
    const hallwayItems: PlacedFurniture[] = [];
    const patioItems: PlacedFurniture[] = [];
    const ph = prevLayout.hallwayRect;
    const pd = prevLayout.newRoomDoor.rect;

    for (const item of this.#furniture.values()) {
      let matchedRoomId: string | null = null;
      for (const prevRoom of prevLayout.rooms) {
        const r = prevRoom.rect;
        if (item.x >= r.x && item.x <= r.x + r.w && item.y >= r.y && item.y <= r.y + r.h) {
          matchedRoomId = prevRoom.id;
          break;
        }
      }
      if (matchedRoomId) {
        let list = roomItemsById.get(matchedRoomId);
        if (!list) {
          list = [];
          roomItemsById.set(matchedRoomId, list);
        }
        list.push(item);
      } else if (
        item.x >= ph.x &&
        item.x <= ph.x + ph.w &&
        item.y >= ph.y &&
        item.y <= ph.y + ph.h
      ) {
        hallwayItems.push(item);
      } else if (
        item.x >= pd.x &&
        item.x <= pd.x + pd.w &&
        item.y >= pd.y &&
        item.y <= pd.y + pd.h
      ) {
        patioItems.push(item);
      }
    }

    const applyShift = (item: PlacedFurniture, nx: number, ny: number) => {
      if (nx !== item.x || ny !== item.y) {
        shifts.set(item.id, { dx: nx - item.x, dy: ny - item.y });
        this.#furniture.set(item.id, { ...item, x: nx, y: ny });
      }
    };

    for (const prevRoom of prevLayout.rooms) {
      const items = roomItemsById.get(prevRoom.id);
      if (!items || items.length === 0) continue;
      const nextRoom = nextRoomById.get(prevRoom.id);
      if (!nextRoom) continue;

      const r = prevRoom.rect;
      const nr = nextRoom.rect;
      const rectSame = nr.x === r.x && nr.y === r.y && nr.w === r.w && nr.h === r.h;
      const sizeSame = nr.w === r.w && nr.h === r.h;
      const prevZones = prevZonesByRoomId.get(prevRoom.id) ?? [];
      const nextZones = nextZonesByRoomId.get(nextRoom.id) ?? [];
      const zonesSame = roomZonesUnchanged(prevRoom, nextRoom, prevZones, nextZones);

      if (rectSame && zonesSame) {
        continue;
      }

      if (sizeSame && zonesSame) {
        const dx = nr.x - r.x;
        const dy = nr.y - r.y;
        for (const item of items) {
          applyShift(item, Math.round(item.x + dx), Math.round(item.y + dy));
        }
        continue;
      }

      const zoneRects = nextZones.map((z) => z.rect);
      const doorObstacles = [roomDoorClearanceRect(nextRoom)];
      const placedBoxes: Rect[] = [];
      const blockedEntries: Array<{
        readonly item: PlacedFurniture;
        readonly tx: number;
        readonly ty: number;
        readonly hw: number;
        readonly hh: number;
      }> = [];

      for (const item of items) {
        const { hw, hh } = getFurnitureHalfExtents(item.kind, item.rotation);
        const tx = sizeSame
          ? Math.round(item.x + (nr.x - r.x))
          : Math.round(nr.x + ((item.x - r.x) / Math.max(1, r.w)) * nr.w);
        const ty = sizeSame
          ? Math.round(item.y + (nr.y - r.y))
          : Math.round(nr.y + ((item.y - r.y) / Math.max(1, r.h)) * nr.h);
        const box = makeItemBox(tx, ty, hw, hh);
        const zonePad = sizeSame ? 4 : 6;
        const hitsZone = zoneRects.some((zr) => rectsIntersect(box, zr, zonePad));
        const hitsDoor = doorObstacles.some((dr) => rectsIntersect(box, dr, 0));
        const hitsPlaced = placedBoxes.some((pb) => rectsIntersect(box, pb, 4));
        const outOfWalls = sizeSame
          ? tx < nr.x + 4 || tx > nr.x + nr.w - 4 || ty < nr.y + 4 || ty > nr.y + nr.h - 4
          : tx - hw < nr.x + 6 ||
            tx + hw > nr.x + nr.w - 6 ||
            ty - hh < nr.y + 6 ||
            ty + hh > nr.y + nr.h - 6;

        if (!hitsZone && !hitsDoor && !hitsPlaced && !outOfWalls) {
          placedBoxes.push(box);
          applyShift(item, tx, ty);
        } else {
          blockedEntries.push({ item, tx, ty, hw, hh });
        }
      }

      for (const entry of blockedEntries) {
        const free = findNearestFreeSpot(
          entry.tx,
          entry.ty,
          entry.hw,
          entry.hh,
          nr,
          zoneRects,
          doorObstacles,
          placedBoxes,
        );
        placedBoxes.push(makeItemBox(free.x, free.y, entry.hw, entry.hh));
        applyShift(entry.item, free.x, free.y);
      }
    }

    if (hallwayItems.length > 0) {
      const nh = nextLayout.hallwayRect;
      const hallDx = nh.x - ph.x;
      const hallDy = nh.y - ph.y;
      const prevHallObstacles = hallwayObstacleRects(prevLayout);
      const nextHallObstacles = hallwayObstacleRects(nextLayout);
      const hallPlaced: Rect[] = [];
      const hallBlocked: Array<{
        readonly item: PlacedFurniture;
        readonly tx: number;
        readonly ty: number;
        readonly hw: number;
        readonly hh: number;
      }> = [];

      for (const item of hallwayItems) {
        const { hw, hh } = getFurnitureHalfExtents(item.kind, item.rotation);
        const tx = Math.round(item.x + hallDx);
        const ty = Math.round(item.y + hallDy);
        const prevBox = makeItemBox(item.x, item.y, hw, hh);
        const nextBox = makeItemBox(tx, ty, hw, hh);
        const outOfHall =
          tx - hw < nh.x + 4 ||
          tx + hw > nh.x + nh.w - 4 ||
          ty - hh < nh.y + 4 ||
          ty + hh > nh.y + nh.h - 4;
        const wasBlockedBefore = prevHallObstacles.some((obs) => rectsIntersect(prevBox, obs, 0));
        const blockedNow = nextHallObstacles.some((obs) => rectsIntersect(nextBox, obs, 0));
        const newlyBlocked = blockedNow && !wasBlockedBefore;
        const hitsPlaced = hallPlaced.some((pb) => rectsIntersect(nextBox, pb, 4));

        if (!outOfHall && !newlyBlocked && !hitsPlaced) {
          hallPlaced.push(nextBox);
          applyShift(item, tx, ty);
        } else {
          hallBlocked.push({ item, tx, ty, hw, hh });
        }
      }

      for (const entry of hallBlocked) {
        const free = findNearestFreeSpot(
          entry.tx,
          entry.ty,
          entry.hw,
          entry.hh,
          nh,
          [],
          nextHallObstacles,
          hallPlaced,
        );
        hallPlaced.push(makeItemBox(free.x, free.y, entry.hw, entry.hh));
        applyShift(entry.item, free.x, free.y);
      }
    }

    if (patioItems.length > 0) {
      const nd = nextLayout.newRoomDoor.rect;
      const doorDx = nd.x - pd.x;
      const doorDy = nd.y - pd.y;
      if (doorDx !== 0 || doorDy !== 0 || nd.w !== pd.w || nd.h !== pd.h) {
        const patioPlaced: Rect[] = [];
        const patioBlocked: Array<{
          readonly item: PlacedFurniture;
          readonly tx: number;
          readonly ty: number;
          readonly hw: number;
          readonly hh: number;
        }> = [];
        for (const item of patioItems) {
          const { hw, hh } = getFurnitureHalfExtents(item.kind, item.rotation);
          const tx =
            nd.w === pd.w
              ? Math.round(item.x + doorDx)
              : Math.round(nd.x + ((item.x - pd.x) / Math.max(1, pd.w)) * nd.w);
          const ty =
            nd.h === pd.h
              ? Math.round(item.y + doorDy)
              : Math.round(nd.y + ((item.y - pd.y) / Math.max(1, pd.h)) * nd.h);
          const box = makeItemBox(tx, ty, hw, hh);
          const outOfPatio =
            tx < nd.x + 6 || tx > nd.x + nd.w - 6 || ty < nd.y + 6 || ty > nd.y + nd.h - 6;
          if (!outOfPatio && !patioPlaced.some((pb) => rectsIntersect(box, pb, 4))) {
            patioPlaced.push(box);
            applyShift(item, tx, ty);
          } else {
            patioBlocked.push({ item, tx, ty, hw, hh });
          }
        }
        for (const entry of patioBlocked) {
          const free = findNearestFreeSpot(
            entry.tx,
            entry.ty,
            entry.hw,
            entry.hh,
            nd,
            [],
            [],
            patioPlaced,
          );
          patioPlaced.push(makeItemBox(free.x, free.y, entry.hw, entry.hh));
          applyShift(entry.item, free.x, free.y);
        }
      }
    }

    if (shifts.size > 0) {
      this.#persist();
    }
    return shifts;
  }

  pinThread(hostId: string, threadId: string): void {
    const key = `${hostId}:${threadId}`;
    if (this.#pinnedKeys.has(key)) return;
    this.#pinnedKeys.add(key);
    this.#persist();
    this.#emitChangeIfNeeded();
  }

  unpinThread(hostId: string, threadId: string): void {
    const key = `${hostId}:${threadId}`;
    this.#unlockedKeys.delete(key);
    if (!this.#pinnedKeys.delete(key)) return;
    this.#persist();
    this.#emitChangeIfNeeded();
  }

  isRoomUnlocked(hostId: string, threadId: string): boolean {
    return this.#unlockedKeys.has(`${hostId}:${threadId}`);
  }

  setRoomUnlocked(hostId: string, threadId: string, unlocked: boolean): void {
    const key = `${hostId}:${threadId}`;
    const changed = unlocked ? !this.#unlockedKeys.has(key) : this.#unlockedKeys.has(key);
    if (!changed) return;
    if (unlocked) {
      this.#unlockedKeys.add(key);
    } else {
      this.#unlockedKeys.delete(key);
    }
    this.#persist();
    this.#emitChangeIfNeeded();
  }

  getUnlockedKeys(): ReadonlySet<string> {
    return this.#unlockedKeys;
  }

  isHostOwner(hostId: string, avatarId: string, avatarName: string): boolean {
    const adapter = this.#adapters.get(hostId);
    if (!adapter) return false;
    const ownerUserId = this.#ownerUserIdByHostId.get(hostId) ?? null;
    if (ownerUserId) {
      if (ownerUserId === avatarId) return true;
      let hasIdMatchedHost = false;
      for (const uid of this.#ownerUserIdByHostId.values()) {
        if (uid === avatarId) {
          hasIdMatchedHost = true;
          break;
        }
      }
      if (hasIdMatchedHost) return false;
    }
    const cleanName = avatarName.trim().toLowerCase();
    return cleanName.length > 0 && adapter.ownerName.trim().toLowerCase() === cleanName;
  }

  getOwnedHostIds(avatarId: string, avatarName: string): string[] {
    const owned: string[] = [];
    for (const hostId of this.#adapters.keys()) {
      if (this.isHostOwner(hostId, avatarId, avatarName)) {
        owned.push(hostId);
      }
    }
    return owned;
  }

  unpinThreadsForHost(hostId: string): string[] {
    const removed: string[] = [];
    const prefix = `${hostId}:`;
    for (const key of Array.from(this.#pinnedKeys)) {
      if (key.startsWith(prefix)) {
        this.#pinnedKeys.delete(key);
        this.#unlockedKeys.delete(key);
        removed.push(key.slice(prefix.length));
      }
    }
    if (removed.length > 0) {
      this.#persist();
      this.#emitChangeIfNeeded();
    }
    return removed;
  }

  isThreadPinned(hostId: string, threadId: string): boolean {
    if (this.#pinAllByDefault) return true;
    return this.#pinnedKeys.has(`${hostId}:${threadId}`);
  }

  #addDirectInternal(cfg: PersistedDirectHost): void {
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

  onChange(listener: () => void): () => void {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  }

  #emitChangeIfNeeded(): void {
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
    const availableIds = this.getAllThreads().map((t) => `${t.hostId}:${t.id}:${t.title}`);
    const digest = JSON.stringify({
      summaries: this.getHostSummaries(),
      disabled: Array.from(this.#disabledHostIds).sort(),
      pinned: Array.from(this.#pinnedKeys).sort(),
      unlocked: Array.from(this.#unlockedKeys).sort(),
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

  enableDemoHost(): void {
    const demo = new DemoT3HostAdapter();
    this.#adapters.set(demo.id, demo);
  }

  #hasPinnedThreadsForHost(hostId: string): boolean {
    const prefix = `${hostId}:`;
    for (const key of this.#pinnedKeys) {
      if (key.startsWith(prefix)) {
        return true;
      }
    }
    return false;
  }

  registerDirectHost(options: {
    name: string;
    baseUrl: string;
    token: string;
    mcpToken?: string | null;
    ownerName: string;
    ownerUserId?: string | null;
  }): string {
    const normalizedBase = options.baseUrl.replace(/\/+$/, "");
    for (const existing of Array.from(this.#directConfigs.values())) {
      const sameOwner =
        existing.ownerUserId && options.ownerUserId
          ? existing.ownerUserId === options.ownerUserId
          : !existing.ownerUserId &&
            existing.ownerName.trim().toLowerCase() === options.ownerName.trim().toLowerCase();
      if (!sameOwner) continue;
      const isSameUrl = existing.baseUrl === normalizedBase;
      const summary = this.#summaries.get(existing.id);
      const isDeadDuplicate =
        !isSameUrl &&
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

  registerTunnelHost(options: {
    id: string;
    name: string;
    ownerName: string;
    ownerUserId?: string | null;
    transport: T3Transport;
  }): void {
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

  removeHost(hostId: string): boolean {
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

  getDirectHostConfig(hostId: string): PersistedDirectHost | null {
    return this.#directConfigs.get(hostId) ?? null;
  }

  findDirectHostForOwner(
    ownerUserId: string | null,
    ownerName: string,
  ): PersistedDirectHost | null {
    const ownerLower = ownerName.trim().toLowerCase();
    let fallback: PersistedDirectHost | null = null;
    for (const cfg of this.#directConfigs.values()) {
      if (this.#disabledHostIds.has(cfg.id)) continue;
      const sameOwner =
        (ownerUserId && cfg.ownerUserId && cfg.ownerUserId === ownerUserId) ||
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

  upgradeDirectHostCredentials(
    hostId: string,
    options: {
      token: string;
      mcpToken?: string | null;
    },
  ): boolean {
    const existing = this.#directConfigs.get(hostId);
    if (!existing) return false;
    const updated: PersistedDirectHost = {
      ...existing,
      token: options.token,
      mcpToken: options.mcpToken ?? existing.mcpToken ?? null,
    };
    this.#addDirectInternal(updated);
    this.#persist();
    return true;
  }

  getAdapter(hostId: string): T3HostAdapter | null {
    return this.#adapters.get(hostId) ?? null;
  }

  async setHostEnabled(hostId: string, enabled: boolean): Promise<boolean> {
    if (!this.#adapters.has(hostId)) return false;
    if (enabled) {
      this.#disabledHostIds.delete(hostId);
    } else {
      this.#disabledHostIds.add(hostId);
    }
    this.#persist();
    if (enabled) {
      await this.refreshHost(hostId);
    } else {
      this.#emitChangeIfNeeded();
    }
    return true;
  }

  isHostEnabled(hostId: string): boolean {
    return !this.#disabledHostIds.has(hostId);
  }

  getHostSummaries(): T3HostSummary[] {
    return Array.from(this.#summaries.values()).map((summary) => ({
      ...summary,
      ownerUserId: this.#ownerUserIdByHostId.get(summary.id) ?? null,
      enabled: !this.#disabledHostIds.has(summary.id),
      connected: !this.#disabledHostIds.has(summary.id) && summary.connected,
    }));
  }

  getAllThreads(): T3ThreadSummary[] {
    const all: T3ThreadSummary[] = [];
    for (const list of this.#threadsByHost.values()) {
      for (const thread of list) {
        if (thread.title === "Вахтёр — Discord Call") continue;
        all.push(thread);
      }
    }
    return all;
  }

  getVisibleThreads(): T3ThreadSummary[] {
    if (this.#pinAllByDefault) {
      return this.getAllThreads();
    }
    const visible: T3ThreadSummary[] = [];
    for (const thread of this.getAllThreads()) {
      if (this.#pinnedKeys.has(`${thread.hostId}:${thread.id}`)) {
        visible.push(thread);
      }
    }
    return visible;
  }

  resolveVoiceHost(preferredHostId: string | null, fallbackHostId: string | null): T3HostAdapter | null {
    const candidates = [preferredHostId, fallbackHostId].filter(
      (id): id is string => id !== null && id.length > 0,
    );
    for (const id of candidates) {
      const adapter = this.#adapters.get(id);
      const summary = this.#summaries.get(id);
      if (adapter && !this.#disabledHostIds.has(id) && summary?.connected) {
        return adapter;
      }
    }
    for (const [id, adapter] of this.#adapters) {
      const summary = this.#summaries.get(id);
      if (!this.#disabledHostIds.has(id) && summary?.connected && summary.speechAvailable) {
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

  async refreshHost(hostId: string): Promise<void> {
    const adapter = this.#adapters.get(hostId);
    if (!adapter || this.#disabledHostIds.has(hostId)) return;
    const { summary, threads } = await adapter.refresh();
    this.#summaries.set(hostId, summary);
    this.#threadsByHost.set(hostId, threads);
    this.#emitChangeIfNeeded();
  }

  async refreshAll(): Promise<void> {
    const entries = Array.from(this.#adapters.entries());
    await Promise.all(
      entries.map(async ([id, adapter]) => {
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
        this.#threadsByHost.set(id, threads);
      }),
    );
    this.#emitChangeIfNeeded();
  }

  startPolling(intervalMs = 4000): void {
    if (this.#refreshTimer) return;
    this.#refreshTimer = setInterval(() => {
      void this.refreshAll();
    }, intervalMs);
  }

  stopPolling(): void {
    if (this.#refreshTimer) {
      clearInterval(this.#refreshTimer);
      this.#refreshTimer = null;
    }
  }
}
