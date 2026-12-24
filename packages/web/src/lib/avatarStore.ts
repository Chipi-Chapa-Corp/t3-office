import type { AvatarState, ServerMessage } from "@t3-office/protocol";

export type Gestured = Extract<ServerMessage, { type: "gestured" }>;

const VOICE_LASTS_MS = 500;

export class AvatarStore {
  readonly #avatars = new Map<string, AvatarState>();
  readonly #listeners = new Set<() => void>();
  #voices: Readonly<Record<string, number>> = {};
  #heardAt = -Infinity;
  readonly #gestures = new Map<string, Gestured>();

  setAll(list: readonly AvatarState[]): void {
    this.#avatars.clear();
    for (const a of list) {
      this.#avatars.set(a.id, a);
    }
    this.#notify();
  }

  upsert(avatar: AvatarState): void {
    this.#avatars.set(avatar.id, avatar);
    this.#notify();
  }

  remove(avatarId: string): void {
    this.#gestures.delete(avatarId);
    if (this.#avatars.delete(avatarId)) {
      this.#notify();
    }
  }

  get(id: string): AvatarState | null {
    return this.#avatars.get(id) ?? null;
  }

  hear(voices: Readonly<Record<string, number>>): void {
    this.#voices = voices;
    this.#heardAt = performance.now();
  }

  noteGesture(gestured: Gestured): void {
    this.#gestures.set(gestured.avatarId, gestured);
  }

  gestureOf(id: string): Gestured | null {
    return this.#gestures.get(id) ?? null;
  }

  voiceOf(id: string): number {
    return performance.now() - this.#heardAt < VOICE_LASTS_MS ? (this.#voices[id] ?? 0) : 0;
  }

  values(): IterableIterator<AvatarState> {
    return this.#avatars.values();
  }

  size(): number {
    return this.#avatars.size;
  }

  countInZone(zoneId: string): number {
    let count = 0;
    for (const a of this.#avatars.values()) {
      if (a.activeZoneId === zoneId) count += 1;
    }
    return count;
  }

  subscribe(listener: () => void): () => void {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  }

  #notify(): void {
    for (const listener of this.#listeners) {
      listener();
    }
  }
}
