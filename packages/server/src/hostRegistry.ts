import crypto from "node:crypto";
import type {
  FurnitureKind,
  OfficeLayout,
  PlacedFurniture,
  Rect,
  T3HostSummary,
  T3ThreadSummary,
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

export class HostRegistry {
  readonly #adapters = new Map<string, T3HostAdapter>();
  readonly #directConfigs = new Map<string, PersistedDirectHost>();
  readonly #disabledHostIds = new Set<string>();
  readonly #pinnedKeys = new Set<string>();
  readonly #furniture = new Map<string, PlacedFurniture>();
  readonly #archivedRooms: ArchivedRoomTemplate[] = [];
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
      for (const item of data.furniture) {
        this.#furniture.set(item.id, item);
      }
      for (const tmpl of data.archivedRooms) {
        if (tmpl.items.length > 0) {
          this.#archivedRooms.push(tmpl);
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
    this.#store.save({
      hosts: Array.from(this.#directConfigs.values()).map((h) => ({
        ...h,
        enabled: !this.#disabledHostIds.has(h.id),
      })),
      pinnedThreads,
      furniture: Array.from(this.#furniture.values()),
      archivedRooms: this.#archivedRooms,
    });
  }

  getFurniture(): PlacedFurniture[] {
    return Array.from(this.#furniture.values());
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

  populateRoomFromRandomArchive(roomRect: Rect): PlacedFurniture[] {
    if (this.#archivedRooms.length === 0) return [];
    if (this.#collectRoomItems(roomRect).length > 0) return [];
    const pick = this.#archivedRooms[Math.floor(Math.random() * this.#archivedRooms.length)]!;
    const created: PlacedFurniture[] = [];
    const pad = 22;
    for (const entry of pick.items) {
      const x = Math.round(
        Math.max(roomRect.x + pad, Math.min(roomRect.x + roomRect.w - pad, roomRect.x + entry.rx)),
      );
      const y = Math.round(
        Math.max(roomRect.y + pad, Math.min(roomRect.y + roomRect.h - pad, roomRect.y + entry.ry)),
      );
      const item: PlacedFurniture = {
        id: `furn-${crypto.randomBytes(4).toString("hex")}`,
        kind: entry.kind,
        x,
        y,
        rotation: entry.rotation,
      };
      this.#furniture.set(item.id, item);
      created.push(item);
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
    };
    this.#furniture.set(item.id, item);
    this.#persist();
    return item;
  }

  removeFurniture(id: string): boolean {
    const removed = this.#furniture.delete(id);
    if (removed) {
      this.#persist();
    }
    return removed;
  }

  reanchorFurnitureForLayoutShift(prevLayout: OfficeLayout, nextLayout: OfficeLayout): boolean {
    if (prevLayout.rooms.length === 0 || this.#furniture.size === 0) return false;
    const nextRoomById = new Map(nextLayout.rooms.map((r) => [r.id, r]));
    const hallDx = nextLayout.hallwayRect.x - prevLayout.hallwayRect.x;
    const hallDy = nextLayout.hallwayRect.y - prevLayout.hallwayRect.y;
    let moved = false;

    for (const item of this.#furniture.values()) {
      let matchedRoom = false;
      for (const prevRoom of prevLayout.rooms) {
        const r = prevRoom.rect;
        if (item.x >= r.x && item.x <= r.x + r.w && item.y >= r.y && item.y <= r.y + r.h) {
          matchedRoom = true;
          const nextRoom = nextRoomById.get(prevRoom.id);
          if (nextRoom) {
            const doorOnBottom = prevRoom.doorRect.y > r.y + r.h / 2;
            const prevAnchorY = doorOnBottom ? r.y + r.h : r.y;
            const nextAnchorY = doorOnBottom
              ? nextRoom.rect.y + nextRoom.rect.h
              : nextRoom.rect.y;
            const dx = nextRoom.rect.x - r.x;
            const dy = nextAnchorY - prevAnchorY;
            if (dx !== 0 || dy !== 0) {
              const pad = 18;
              const nx = Math.round(
                Math.max(
                  nextRoom.rect.x + pad,
                  Math.min(nextRoom.rect.x + nextRoom.rect.w - pad, item.x + dx),
                ),
              );
              const ny = Math.round(
                Math.max(
                  nextRoom.rect.y + pad,
                  Math.min(nextRoom.rect.y + nextRoom.rect.h - pad, item.y + dy),
                ),
              );
              this.#furniture.set(item.id, { ...item, x: nx, y: ny });
              moved = true;
            }
          }
          break;
        }
      }
      if (!matchedRoom && (hallDx !== 0 || hallDy !== 0)) {
        const h = prevLayout.hallwayRect;
        if (item.x >= h.x && item.x <= h.x + h.w && item.y >= h.y && item.y <= h.y + h.h) {
          this.#furniture.set(item.id, {
            ...item,
            x: Math.round(item.x + hallDx),
            y: Math.round(item.y + hallDy),
          });
          moved = true;
        }
      }
    }

    if (moved) {
      this.#persist();
    }
    return moved;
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
    if (!this.#pinnedKeys.delete(key)) return;
    this.#persist();
    this.#emitChangeIfNeeded();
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

  registerDirectHost(options: {
    name: string;
    baseUrl: string;
    token: string;
    mcpToken?: string | null;
    ownerName: string;
  }): string {
    const normalizedBase = options.baseUrl.replace(/\/+$/, "");
    for (const existing of this.#directConfigs.values()) {
      if (existing.baseUrl === normalizedBase && existing.ownerName === options.ownerName) {
        this.#adapters.delete(existing.id);
        this.#directConfigs.delete(existing.id);
        this.#summaries.delete(existing.id);
        this.#threadsByHost.delete(existing.id);
      }
    }
    const id = `direct-${crypto.randomBytes(4).toString("hex")}`;
    this.#addDirectInternal({
      id,
      name: options.name,
      ownerName: options.ownerName,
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
  }

  removeHost(hostId: string): boolean {
    const existed = this.#adapters.delete(hostId);
    const removedDirect = this.#directConfigs.delete(hostId);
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
      enabled: !this.#disabledHostIds.has(summary.id),
      connected: !this.#disabledHostIds.has(summary.id) && summary.connected,
    }));
  }

  getAllThreads(): T3ThreadSummary[] {
    const all: T3ThreadSummary[] = [];
    for (const [hostId, list] of this.#threadsByHost) {
      if (this.#disabledHostIds.has(hostId)) continue;
      for (const thread of list) {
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
