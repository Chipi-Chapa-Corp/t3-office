import crypto from "node:crypto";
import type {
  FurnitureKind,
  PlacedFurniture,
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
import type { HostStore, PersistedDirectHost, PersistedPinnedThread } from "./hostStore.ts";

export class HostRegistry {
  readonly #adapters = new Map<string, T3HostAdapter>();
  readonly #directConfigs = new Map<string, PersistedDirectHost>();
  readonly #pinnedKeys = new Set<string>();
  readonly #furniture = new Map<string, PlacedFurniture>();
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
        this.#addDirectInternal(saved);
      }
      for (const pin of data.pinnedThreads) {
        this.#pinnedKeys.add(`${pin.hostId}:${pin.threadId}`);
      }
      for (const item of data.furniture) {
        this.#furniture.set(item.id, item);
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
      hosts: Array.from(this.#directConfigs.values()),
      pinnedThreads,
      furniture: Array.from(this.#furniture.values()),
    });
  }

  getFurniture(): PlacedFurniture[] {
    return Array.from(this.#furniture.values());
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
      summaries: Array.from(this.#summaries.values()),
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

  getHostSummaries(): T3HostSummary[] {
    return Array.from(this.#summaries.values());
  }

  getAllThreads(): T3ThreadSummary[] {
    const all: T3ThreadSummary[] = [];
    for (const list of this.#threadsByHost.values()) {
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
      if (adapter && summary?.connected) {
        return adapter;
      }
    }
    for (const [id, adapter] of this.#adapters) {
      const summary = this.#summaries.get(id);
      if (summary?.connected && summary.speechAvailable) {
        return adapter;
      }
    }
    for (const [id, adapter] of this.#adapters) {
      const summary = this.#summaries.get(id);
      if (summary?.connected) {
        return adapter;
      }
    }
    return null;
  }

  async refreshHost(hostId: string): Promise<void> {
    const adapter = this.#adapters.get(hostId);
    if (!adapter) return;
    const { summary, threads } = await adapter.refresh();
    this.#summaries.set(hostId, summary);
    this.#threadsByHost.set(hostId, threads);
    this.#emitChangeIfNeeded();
  }

  async refreshAll(): Promise<void> {
    const entries = Array.from(this.#adapters.entries());
    await Promise.all(
      entries.map(async ([id, adapter]) => {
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
