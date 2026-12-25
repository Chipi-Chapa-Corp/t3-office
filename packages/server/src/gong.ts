import { randomUUID } from "node:crypto";
import { type GongNews, type Release, ReleaseSchema } from "@t3-office/protocol";
import { z } from "zod";
import { SavedSoon } from "./savedSoon.ts";

export const ANNOUNCED_EVERY_MS = 60 * 60_000;
export const STRUCK_EVERY_MS = 4_000;
const MOST_KEPT = 60;

export type Announced = { readonly release: Release } | { readonly refusal: string };

export interface GongRoom {
  readonly hasGong: () => boolean;
  readonly broadcast: (news: GongNews) => void;
}

export class Gong {
  readonly #room: GongRoom;
  readonly #file: SavedSoon<Release[]>;
  readonly #releases: Release[];
  readonly #struckAt = new Map<string, number>();

  constructor(file: string | null, room: GongRoom) {
    this.#room = room;
    this.#file = new SavedSoon({ file, schema: z.array(ReleaseSchema), read: () => this.#releases, onSave: () => undefined });
    this.#releases = this.#file.saved ?? [];
  }

  get latest(): Release | null {
    return this.#releases.at(-1) ?? null;
  }

  strike(furnitureId: string, now = Date.now()): boolean {
    if (now - (this.#struckAt.get(furnitureId) ?? -Infinity) < STRUCK_EVERY_MS) return false;
    this.#struckAt.set(furnitureId, now);
    return true;
  }

  announce(words: Pick<Release, "title" | "line" | "by">, now = Date.now()): Announced {
    if (!this.#room.hasGong()) return { refusal: "There is no gong in the office. office_place_furniture can put one up (kind gong)." };
    const wait = this.latest ? this.latest.at + ANNOUNCED_EVERY_MS - now : 0;
    if (wait > 0) return { refusal: `"${this.latest!.title}" was announced less than an hour ago, and the gong sounds for one release an hour. Try again in ${Math.ceil(wait / 60_000)} minutes, if it is still big news then.` };
    const release = { ...words, id: randomUUID(), at: now };
    this.#releases.push(release);
    this.#releases.splice(0, this.#releases.length - MOST_KEPT);
    this.#file.saveSoon();
    this.#room.broadcast({ type: "release_announced", release });
    return { release };
  }

  flush(): void {
    this.#file.save();
  }
}
