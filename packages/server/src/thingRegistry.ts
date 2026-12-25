import fs from "node:fs";
import path from "node:path";
import {
  type Course,
  type Departure,
  findOfficeArea,
  isOfficeArea,
  type Landing,
  LAST_STEP,
  type LeftPlace,
  locateInArea,
  MOST_MADE,
  shareOf,
  type OfficeLayout,
  spotOf,
  type ThingPlace,
  type ThingState,
  ThingStateSchema,
} from "@t3-office/protocol";
import { z } from "zod";

export const HOLDER_GRACE_MS = 60_000;
export const ABANDONED_AFTER_MS = 10 * 60_000;
export const REFILLED_AFTER_MS = 3 * 60_000;
const MOST_THINGS = 2_000;
export const MOST_LYING: Readonly<Record<string, number>> = { goods: 200, photo: 40 };
const HARD_LIMIT = 2;

export interface Surroundings {
  readonly layout: OfficeLayout;
  isPresent(avatarId: string): boolean;
  isWatched(id: string): boolean;
}

function isIndoors({ frame, spot }: LeftPlace, layout: OfficeLayout): boolean {
  const area = findOfficeArea(layout, frame.area);
  if (!area) return false;
  const { x, y } = locateInArea(frame, spot, area);
  return x > area.x && x < area.x + area.w && y > area.y && y < area.y + area.h;
}

type Situation = Omit<ThingState, "id">;

function whenLeaves(place: ThingPlace, adriftSince: number): number {
  if (place.type === "gone") return place.since + REFILLED_AFTER_MS;
  if (place.type !== "left") return adriftSince + HOLDER_GRACE_MS;
  return (isOfficeArea(place.frame.area) ? adriftSince : place.since) + ABANDONED_AFTER_MS;
}

const isPrint = (id: string) => id.startsWith("photo:");

function isAdrift(place: ThingPlace, { layout, isPresent }: Surroundings): boolean {
  if (place.type === "gone") return true;
  if (place.type === "home") return false;
  if (place.type !== "left") return !isPresent(place.by);
  return !isOfficeArea(place.frame.area) || !isIndoors(place, layout);
}

function landed(place: ThingPlace): ThingPlace {
  if (place.type === "left") return { ...place, flight: null };
  return place.type === "gone" ? { ...place, departure: null } : place;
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
  readonly #moved: Map<string, Situation>;
  readonly #adriftSince = new Map<string, number>();
  readonly #underway = new Map<string, Landing>();

  constructor(filePath: string | null, now: () => number = Date.now) {
    this.#filePath = filePath;
    this.#now = now;
    this.#moved = new Map((filePath ? readThings(filePath) : []).map(({ id, ...situation }) => [id, situation]));
  }

  list(): ThingState[] {
    return Array.from(this.#moved, ([id, { place, ...situation }]) => ({ id, ...situation, place: landed(place) }));
  }

  get(id: string): ThingState | null {
    const situation = this.#moved.get(id);
    return situation ? { id, ...situation } : null;
  }

  heldBy(avatarId: string): ThingState | null {
    return this.#carriedBy(avatarId, "held");
  }

  take(id: string, avatarId: string, isUsed: boolean): ThingState | null {
    if (!this.#isLoose(id) || this.heldBy(avatarId)) return null;
    return this.#move(id, { step: this.#stepOf(id), place: { type: "held", by: avatarId, isUsed } });
  }

  give(id: string, avatarId: string, friend: string): ThingState | null {
    const held = this.heldBy(avatarId);
    return held?.id === id && !this.heldBy(friend) ? this.#move(id, { step: held.step, place: { type: "held", by: friend, isUsed: false } }) : null;
  }

  use({ id, isUsed, step }: Pick<ThingState, "id" | "step"> & { readonly isUsed: boolean }, avatarId: string): ThingState | null {
    return this.heldBy(avatarId)?.id === id ? this.#move(id, { step, place: { type: "held", by: avatarId, isUsed } }) : null;
  }

  wear(id: string, avatarId: string, isWorn: boolean): ThingState | null {
    const [from, to] = isWorn ? (["held", "worn"] as const) : (["worn", "held"] as const);
    const thing = this.#carriedBy(avatarId, from);
    if (thing?.id !== id || this.#carriedBy(avatarId, to)) return null;
    return this.#move(id, { step: thing.step, place: to === "worn" ? { type: to, by: avatarId } : { type: to, by: avatarId, isUsed: false } });
  }

  write({ id, note }: { readonly id: string; readonly note: string }, avatarId: string): ThingState | null {
    const held = this.heldBy(avatarId);
    return held?.id === id ? this.#move(id, { ...held, note }) : null;
  }

  snap({ id, photo, picture, ...landing }: Landing & Pick<ThingState, "id"> & { readonly photo: string; readonly picture: string }, avatarId: string): ThingState | null {
    if (this.heldBy(avatarId)?.id !== id || this.#moved.has(photo) || !this.#hasRoomFor(photo)) return null;
    return this.#move(photo, { step: 0, picture, place: { type: "left", since: this.#now(), ...landing } });
  }

  finish({ id, departure }: Pick<ThingState, "id"> & { readonly departure: Departure }, avatarId: string): ThingState | null {
    return this.heldBy(avatarId)?.id === id ? this.#move(id, { step: 0, place: { type: "gone", since: this.#now(), departure } }) : null;
  }

  water({ id, ids }: { readonly id: string; readonly ids: readonly string[] }, avatarId: string): string[] {
    const held = this.heldBy(avatarId);
    if (held?.id !== id || held.place.type !== "held" || !held.place.isUsed) return [];
    const grown = [...new Set(ids)].filter((each) => this.#moved.get(each)?.place.type === "gone");
    this.#sendAway(grown);
    return grown;
  }

  release(id: string): void {
    this.#sendAway([id]);
  }

  bringBack(id: string, avatarId: string): string[] {
    if (this.heldBy(avatarId)?.id !== id && this.#carriedBy(avatarId, "worn")?.id !== id) return [];
    this.#sendAway([id]);
    return [id];
  }

  put({ id, ...landing }: Landing & Pick<ThingState, "id">, avatarId: string): ThingState | null {
    return this.heldBy(avatarId)?.id === id ? this.#land(id, landing) : null;
  }

  drive({ id, isSouth, course }: { readonly id: string; readonly isSouth: boolean; readonly course: Course }, avatarId: string): boolean {
    if (this.heldBy(avatarId)?.id !== id) return false;
    this.#underway.set(id, { frame: { area: "street", isEast: false, isSouth }, spot: spotOf(course), flight: null });
    return true;
  }

  leaveBehind(avatarId: string): ThingState | null {
    const id = this.heldBy(avatarId)?.id;
    const landing = id && this.#underway.get(id);
    return landing ? this.#land(id, landing) : null;
  }

  kick({ id, ...landing }: Landing & Pick<ThingState, "id">): ThingState | null {
    return this.#isLoose(id) ? this.#land(id, landing) : null;
  }

  count({ id, ...landing }: Landing & Pick<ThingState, "id">): ThingState | null {
    return this.#isLoose(id) ? this.#land(id, landing, (this.#stepOf(id) % LAST_STEP) + 1) : null;
  }

  make({ id, what, isKept, ...landing }: Landing & Pick<ThingState, "id"> & { readonly what: string; readonly isKept: boolean }, avatarId: string): ThingState | null {
    const known = this.#moved.get(id);
    const making = { made: [...((!isKept && known?.made) || []), { what, at: this.#now() }], isKept: isKept || known?.isKept };
    if (making.made.length > MOST_MADE) return null;
    const held = this.heldBy(avatarId);
    if (held?.id === id) return this.#move(id, { ...held, ...making });
    return this.#isLoose(id) ? this.#land(id, landing, this.#stepOf(id), making) : null;
  }

  share({ id, kind, part, ...landing }: Landing & Pick<ThingState, "id"> & { readonly kind: string; readonly part: number }, avatarId: string): readonly [dish: ThingState, piece: ThingState] | null {
    const { piece, what } = shareOf({ id, kind, part });
    const dish = this.#moved.get(id);
    const made = dish?.made ?? [];
    if (this.heldBy(avatarId) || this.#moved.has(piece) || !this.#hasRoomFor(piece) || made.length === MOST_MADE || made.some((step) => step.what === what)) return null;
    const marked = [...made, { what, at: this.#now() }];
    if (dish?.place.type !== "held" && !this.#isLoose(id)) return null;
    const rest = dish?.place.type === "held" ? this.#move(id, { ...dish, made: marked }) : this.#land(id, landing, this.#stepOf(id), { made: marked });
    return [rest, this.#move(piece, { step: 0, made, place: { type: "held", by: avatarId, isUsed: false } })];
  }

  sendHome(surroundings: Surroundings): string[] {
    const now = this.#now();
    const [surplus, overflow] = [this.#beyond(1), this.#beyond(HARD_LIMIT)];
    const leaving = [...this.#moved].filter(([id, { place }]) => {
      if (overflow.has(id)) return true;
      if (place.type === "left" && surroundings.isWatched(id)) return false;
      if (surplus.has(id)) return true;
      if (!isAdrift(place, surroundings)) {
        this.#adriftSince.delete(id);
        return false;
      }
      const since = this.#adriftSince.get(id) ?? now;
      this.#adriftSince.set(id, since);
      return now >= whenLeaves(place, since);
    });
    const ids = leaving.map(([id]) => id);
    this.#sendAway(ids);
    return ids;
  }

  #beyond(limits: number): ReadonlySet<string> {
    return new Set(
      Object.entries(MOST_LYING).flatMap(([kind, most]) => {
        const lying = [...this.#moved].flatMap(([id, { place }]) => (id.startsWith(`${kind}:`) && place.type === "left" ? [{ id, since: place.since }] : []));
        return lying.sort((a, b) => b.since - a.since).slice(most * limits).map(({ id }) => id);
      }),
    );
  }

  #sendAway(ids: readonly string[]): void {
    for (const id of ids) {
      const { made, isKept } = this.#moved.get(id)!;
      if (isKept) this.#moved.set(id, { step: 0, made, isKept, place: { type: "home" } });
      else this.#moved.delete(id);
      this.#adriftSince.delete(id);
    }
    if (ids.length > 0) this.#save();
  }

  #carriedBy(avatarId: string, how: "held" | "worn"): ThingState | null {
    for (const [id, { step, place }] of this.#moved) if (place.type === how && place.by === avatarId) return { id, step, place };
    return null;
  }

  #isLoose(id: string): boolean {
    const thing = this.#moved.get(id);
    return thing ? thing.place.type === "left" || thing.place.type === "home" : !isPrint(id) && this.#hasRoomFor(id);
  }

  #stepOf(id: string): number {
    return this.#moved.get(id)?.step ?? 0;
  }

  #hasRoomFor(id: string): boolean {
    return this.#moved.has(id) || this.#moved.size < MOST_THINGS;
  }

  #land(id: string, { frame, spot, flight }: Landing, step = this.#stepOf(id), making: Pick<ThingState, "made" | "isKept"> = {}): ThingState {
    return this.#move(id, { ...making, step, place: { type: "left", since: this.#now(), frame, spot, flight } });
  }

  #move(id: string, { step, place, note = this.#moved.get(id)?.note, made = this.#moved.get(id)?.made, isKept = this.#moved.get(id)?.isKept, picture = this.#moved.get(id)?.picture }: Situation): ThingState {
    const situation = { step, note, made, isKept, picture, place };
    this.#moved.set(id, situation);
    this.#adriftSince.delete(id);
    this.#underway.delete(id);
    this.#save();
    return { id, ...situation };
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
