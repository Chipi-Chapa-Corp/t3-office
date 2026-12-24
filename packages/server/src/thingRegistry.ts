import fs from "node:fs";
import path from "node:path";
import {
  findOfficeArea,
  isOfficeArea,
  type LeftPlace,
  locateInArea,
  type OfficeLayout,
  type PutThing,
  roomArea,
  type ThingPlace,
  type ThingState,
  ThingStateSchema,
} from "@t3-office/protocol";
import { z } from "zod";

export const HOLDER_GRACE_MS = 60_000;
export const ABANDONED_AFTER_MS = 10 * 60_000;
const MOST_THINGS = 2_000;

export interface Surroundings {
  readonly layout: OfficeLayout;
  isPresent(avatarId: string): boolean;
}

function isSwallowed({ frame, spot }: LeftPlace, layout: OfficeLayout): boolean {
  const area = findOfficeArea(layout, frame.area);
  if (!area) return true;
  const { x, y } = locateInArea(frame, spot, area);
  return layout.rooms.some(
    ({ id, rect }) => roomArea(id) !== frame.area && x > rect.x && x < rect.x + rect.w && y > rect.y && y < rect.y + rect.h,
  );
}

function isAdrift(place: ThingPlace, { layout, isPresent }: Surroundings): boolean {
  return place.type === "held" ? !isPresent(place.by) : isSwallowed(place, layout);
}

function readThings(filePath: string): ThingState[] {
  if (!fs.existsSync(filePath)) return [];
  try {
    return z.array(ThingStateSchema).parse(JSON.parse(fs.readFileSync(filePath, "utf8")));
  } catch (error) {
    process.stderr.write(`[t3-office] could not read the moved things: ${String(error)}\n`);
    return [];
  }
}

export class ThingRegistry {
  readonly #filePath: string | null;
  readonly #now: () => number;
  readonly #places: Map<string, ThingPlace>;
  readonly #adriftSince = new Map<string, number>();

  constructor(filePath: string | null, now: () => number = Date.now) {
    this.#filePath = filePath;
    this.#now = now;
    this.#places = new Map((filePath ? readThings(filePath) : []).map(({ id, place }) => [id, place]));
  }

  list(): ThingState[] {
    return Array.from(this.#places, ([id, place]) => ({ id, place }));
  }

  get(id: string): ThingState | null {
    const place = this.#places.get(id);
    return place ? { id, place } : null;
  }

  heldBy(avatarId: string): ThingState | null {
    return this.list().find(({ place }) => place.type === "held" && place.by === avatarId) ?? null;
  }

  take(id: string, avatarId: string, isUsed: boolean): ThingState | null {
    const place = this.#places.get(id);
    if (place?.type === "held" || this.heldBy(avatarId)) return null;
    if (!place && this.#places.size >= MOST_THINGS) return null;
    return this.#move(id, { type: "held", by: avatarId, isUsed });
  }

  use(id: string, avatarId: string, isUsed: boolean): ThingState | null {
    return this.#isHeldBy(id, avatarId) ? this.#move(id, { type: "held", by: avatarId, isUsed }) : null;
  }

  put({ id, frame, spot }: PutThing, avatarId: string): ThingState | null {
    if (!this.#isHeldBy(id, avatarId)) return null;
    return this.#move(id, { type: "left", since: this.#now(), frame, spot });
  }

  sendHome(surroundings: Surroundings): string[] {
    const now = this.#now();
    const leaving = [...this.#places].filter(([id, place]) => {
      if (place.type === "left" && !isOfficeArea(place.frame.area)) return now - place.since >= ABANDONED_AFTER_MS;
      if (!isAdrift(place, surroundings)) {
        this.#adriftSince.delete(id);
        return false;
      }
      const since = this.#adriftSince.get(id) ?? now;
      this.#adriftSince.set(id, since);
      return now - since >= (place.type === "held" ? HOLDER_GRACE_MS : ABANDONED_AFTER_MS);
    });
    for (const [id] of leaving) {
      this.#places.delete(id);
      this.#adriftSince.delete(id);
    }
    if (leaving.length > 0) this.#save();
    return leaving.map(([id]) => id);
  }

  #isHeldBy(id: string, avatarId: string): boolean {
    const place = this.#places.get(id);
    return place?.type === "held" && place.by === avatarId;
  }

  #move(id: string, place: ThingPlace): ThingState {
    this.#places.set(id, place);
    this.#adriftSince.delete(id);
    this.#save();
    return { id, place };
  }

  #save(): void {
    if (!this.#filePath) return;
    try {
      fs.mkdirSync(path.dirname(this.#filePath), { recursive: true });
      fs.writeFileSync(`${this.#filePath}.tmp`, JSON.stringify(this.list()));
      fs.renameSync(`${this.#filePath}.tmp`, this.#filePath);
    } catch (error) {
      process.stderr.write(`[t3-office] could not save the moved things: ${String(error)}\n`);
    }
  }
}
