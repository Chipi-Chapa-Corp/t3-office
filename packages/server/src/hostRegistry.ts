import crypto from "node:crypto";
import type { T3HostSummary, T3ThreadSummary } from "@t3-office/protocol";
import {
  DemoT3HostAdapter,
  DirectT3Transport,
  LiveT3HostAdapter,
  type T3HostAdapter,
  type T3Transport,
} from "@t3-office/t3-bridge";
import type { HostStore, PersistedDirectHost } from "./hostStore.ts";

export class HostRegistry {
  readonly #adapters = new Map<string, T3HostAdapter>();
  readonly #directConfigs = new Map<string, PersistedDirectHost>();
  readonly #summaries = new Map<string, T3HostSummary>();
  readonly #threadsByHost = new Map<string, T3ThreadSummary[]>();
  readonly #listeners = new Set<() => void>();
  readonly #store: HostStore | null;
  #lastSnapshotDigest = "";
  #refreshTimer: ReturnType<typeof setInterval> | null = null;

  constructor(store: HostStore | null = null) {
    this.#store = store;
    if (store) {
      for (const saved of store.load()) {
        this.#addDirectInternal(saved);
      }
    }
  }

  #persist(): void {
    if (!this.#store) return;
    this.#store.save(Array.from(this.#directConfigs.values()));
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
    const digest = JSON.stringify({
      summaries: Array.from(this.#summaries.values()),
      threads: this.getAllThreads(),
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
