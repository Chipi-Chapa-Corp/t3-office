import type { Vec } from "../../world/sculptor.ts";
import type { Guest, Moment } from "../venue.ts";
import { awayFrom, settle } from "./stage.ts";

const STANDS_STILL = 0.12;
const RUSHES = 6;
const NOTICES = 5;

interface Manner {
  readonly at: Vec;
  readonly speed: number;
  readonly still: number;
}

export class Manners {
  #known = new Map<string, Manner>();

  step({ guests, dt }: Pick<Moment, "guests" | "dt">): void {
    this.#known = new Map(guests.map(({ id, at }) => {
      const before = this.#known.get(id) ?? { at, speed: 0, still: 0 };
      const pace = awayFrom(at, before.at) / dt;
      return [id, { at, speed: settle(before.speed, pace, NOTICES, dt), still: pace < STANDS_STILL ? before.still + dt : 0 }];
    }));
  }

  stillFor({ id }: Guest): number {
    return this.#known.get(id)?.still ?? 0;
  }

  isRushing({ id }: Guest): boolean {
    return (this.#known.get(id)?.speed ?? 0) > RUSHES;
  }
}

export function nearestTo(spot: Vec, guests: readonly Guest[], within: number): Guest | null {
  return guests.reduce<Guest | null>((best, guest) => (awayFrom(guest.at, spot) < (best ? awayFrom(best.at, spot) : within) ? guest : best), null);
}
