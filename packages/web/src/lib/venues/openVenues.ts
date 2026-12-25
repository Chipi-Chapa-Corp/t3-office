import type { Collider } from "@t3-office/protocol";
import type { TownSeat } from "../world/seats.ts";
import type { LivingVenue, VenueFrame } from "./livingVenue.ts";
import type { Venues } from "./venues.ts";

export class OpenVenues implements Omit<Venues, "root" | "dispose" | "isAtHand" | "notesIn"> {
  readonly #all: readonly Venues[];

  constructor(all: readonly Venues[]) {
    this.#all = all;
  }

  get colliders(): readonly Collider[] {
    return this.#all.flatMap(({ colliders }) => colliders);
  }

  get homes(): readonly LivingVenue[] {
    return this.#all.flatMap(({ homes }) => homes);
  }

  isLocked(key: object): boolean {
    return this.#all.some((venues) => venues.isLocked(key));
  }

  livingIn(key: object): LivingVenue | null {
    return this.#first((venues) => venues.livingIn(key));
  }

  livingAt(spot: Parameters<Venues["livingAt"]>[0]): LivingVenue | null {
    return this.#first((venues) => venues.livingAt(spot));
  }

  collidersNear(x: number, z: number): readonly Collider[] {
    return this.#all.flatMap((venues) => venues.collidersNear(x, z));
  }

  seatOf(id: string): TownSeat | null {
    return this.#first((venues) => venues.seatOf(id));
  }

  deedNear(...near: Parameters<Venues["deedNear"]>): ReturnType<Venues["deedNear"]> {
    return this.#first((venues) => venues.deedNear(...near));
  }

  handiworkNear(...near: Parameters<Venues["handiworkNear"]>): ReturnType<Venues["handiworkNear"]> {
    return this.#first((venues) => venues.handiworkNear(...near));
  }

  hintInSeat(id: string): ReturnType<Venues["hintInSeat"]> {
    return this.#first((venues) => venues.hintInSeat(id));
  }

  press(code: string, seat: string | null): boolean {
    return this.#all.some((venues) => venues.press(code, seat));
  }

  release(code: string): void {
    for (const venues of this.#all) venues.release(code);
  }

  bend(...guest: Parameters<Venues["bend"]>): void {
    for (const venues of this.#all) venues.bend(...guest);
  }

  isBending(guest: string): boolean {
    return this.#all.some((venues) => venues.isBending(guest));
  }

  step(frame: VenueFrame): void {
    for (const venues of this.#all) venues.step(frame);
  }

  #first<T>(find: (venues: Venues) => T | null): T | null {
    for (const venues of this.#all) {
      const found = find(venues);
      if (found !== null) return found;
    }
    return null;
  }
}
