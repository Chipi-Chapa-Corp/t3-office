import type { GongNews, Release } from "@t3-office/protocol";

const SHOWN_FOR_MS = 14_000;
const FRESH_FOR_MS = 3_000;

export class GongStore {
  readonly #listeners = new Set<() => void>();
  readonly #ring: () => void;
  latest: Release | null = null;
  banner: Release | null = null;
  #announcedAt = -Infinity;

  constructor(ring: () => void) {
    this.#ring = ring;
  }

  readonly subscribe = (listener: () => void): (() => void) => {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  };

  hear({ type, release }: GongNews): void {
    this.latest = release;
    if (type === "latest_release") return;
    this.#announcedAt = Date.now();
    this.#ring();
    this.#show(release);
    setTimeout(() => this.banner === release && this.close(), SHOWN_FOR_MS);
  }

  close(): void {
    this.#show(null);
  }

  takeNews(): boolean {
    const isNews = Date.now() - this.#announcedAt < FRESH_FOR_MS;
    this.#announcedAt = -Infinity;
    return isNews;
  }

  #show(release: Release | null): void {
    this.banner = release;
    for (const listener of this.#listeners) listener();
  }
}
