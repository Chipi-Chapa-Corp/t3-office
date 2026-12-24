import { TOWN_SEAT } from "@t3-office/protocol";
import type { ThingHint } from "../things/thingHands.ts";
import type { Carrier, TownSeat } from "./seats.ts";
import type { Driven, LiveStreets } from "./streets/liveStreets.ts";
import type { Route } from "./streets/route.ts";
import { isStanding, type Mover } from "./streets/rules.ts";
import type { Halt } from "./streets/streets.ts";
import type { Spot } from "./townPlan.ts";
import { TRAM, TRAM_COACHES, TRAM_SECTION } from "./vehicles/catalog.ts";
import type { MovingRide } from "./vehicles/fleet.ts";
import { TRAM_FLOOR, TRAM_PLACES, type TramPlace } from "./vehicles/tramPlaces.ts";

export const DOOR_SECONDS = 1.3;
const OPEN = 0.9;
const STEPS_DOWN = 0.75;
const BOARDS_WITHIN = 1.4;
const READS_WITHIN = 4.5;
const NOTICE_HEIGHT = 2.75;
const NOTICE_STEP = 10;
const WALKS_AHEAD = 0.5;
const RATHER_SITS = 3;
const RATHER_HERE = 10;
const TICKET = new RegExp(`^${TOWN_SEAT}tram-(\\d+)-(\\d+)-(\\d+)-(\\d+)$`);

export interface Tram {
  readonly driven: Driven;
  readonly doors: number;
  readonly coaches: readonly { readonly ride: MovingRide; readonly moved: Spot }[];
}

interface Ticket {
  readonly trip: number;
  readonly run: number;
  readonly coach: number;
  readonly place: number;
}

const placeOf = ({ coach, place }: Ticket): TramPlace => TRAM_PLACES[TRAM_COACHES[coach]!.crew][place]!;
const idOf = ({ trip, run, coach, place }: Ticket) => `${TOWN_SEAT}tram-${trip}-${run}-${coach}-${place}`;
const apart = ([x, z]: Spot, [toX, toZ]: Spot) => Math.hypot(toX - x, toZ - z);

function readTicket(id: string): Ticket | null {
  const [trip, run, coach, place] = TICKET.exec(id)?.slice(1).map(Number) ?? [];
  const crew = TRAM_COACHES[coach!]?.crew;
  return crew && place! in TRAM_PLACES[crew] ? { trip: trip!, run: run!, coach: coach!, place: place! } : null;
}

function kerbAt(route: Route, call: number, coach: number, door: number): Spot {
  const { ahead, isTurned } = TRAM_COACHES[coach]!;
  const { x, z, yaw } = route.path.pointAt(route.calls[call]!.at + ahead + (isTurned ? -door : door));
  const out = TRAM_SECTION.halfWidth + STEPS_DOWN;
  return [x - Math.cos(yaw) * out, z + Math.sin(yaw) * out];
}

function kerbFor(route: Route, call: number, ticket: Ticket): Spot {
  const { ahead } = placeOf(ticket);
  const [fore, aft] = TRAM_SECTION.doors;
  return kerbAt(route, call, ticket.coach, ahead > (fore + aft) / 2 ? fore : aft);
}

export function isBoarding(mover: Mover): boolean {
  return isStanding(mover) && mover.stood < mover.route.calls[mover.called]!.hold - DOOR_SECONDS * 2;
}

export class TramRides implements Carrier {
  readonly #trams: readonly Tram[];
  readonly #streets: LiveStreets;
  readonly #halts: readonly Halt[];

  constructor(trams: readonly Tram[], streets: LiveStreets, halts: readonly Halt[]) {
    this.#halts = halts;
    this.#trams = trams;
    this.#streets = streets;
  }

  isAboard(id: string): boolean {
    return readTicket(id) !== null;
  }

  noticeNear(at: Spot): ThingHint | null {
    const halt = this.#halts.find(({ shelter }) => apart(at, [shelter.x, shelter.z]) < READS_WITHIN);
    if (!halt || !this.#streets.isOpen) return null;
    const line = this.#halts.filter(({ lane }) => lane === halt.lane);
    const next = line[line.indexOf(halt) + 1];
    const start = this.#halts.find(({ lane }) => lane !== halt.lane)!;
    const wait = Math.ceil(this.#streets.dueIn(TRAM, halt.lane, line.indexOf(halt)) / NOTICE_STEP) * NOTICE_STEP;
    const note = next
      ? `Tram to ${next.name} ${wait > NOTICE_STEP ? `in ${wait} s` : "is coming"}`
      : `Last stop. Trams leave ${start.name === halt.name ? "across the street" : `from ${start.name}`}`;
    return { at: [halt.shelter.x, NOTICE_HEIGHT, halt.shelter.z], keys: [], note };
  }

  seatAt(id: string): TownSeat | null {
    const ticket = readTicket(id);
    const tram = ticket && this.#tramOf(ticket);
    return tram ? this.#seat(tram, ticket) : null;
  }

  seatNear(at: Spot, isTaken: (id: string) => boolean): TownSeat | null {
    for (const tram of this.#trams) {
      const { mover } = tram.driven;
      if (!mover || tram.doors < OPEN || mover.called === mover.route.calls.length - 1) continue;
      const doors = TRAM_COACHES.flatMap((_, coach) => TRAM_SECTION.doors.map((door) => ({ coach, door, away: apart(at, kerbAt(mover.route, mover.called, coach, door)) })));
      const { coach, door, away } = doors.reduce((nearest, other) => (other.away < nearest.away ? other : nearest));
      if (away > BOARDS_WITHIN) continue;
      return this.#pick(tram, isTaken, (ticket) => {
        const { ahead, height } = placeOf(ticket);
        return (ticket.coach === coach ? 0 : RATHER_HERE) + (height === null ? RATHER_SITS : 0) + Math.abs(ahead - door);
      });
    }
    return null;
  }

  seatBeyond(id: string, heading: number, isTaken: (id: string) => boolean): TownSeat | null {
    const ticket = readTicket(id)!;
    const tram = this.#tramOf(ticket);
    if (!tram) return null;
    const from = this.#seat(tram, ticket);
    return this.#pick(tram, (other) => other === id || isTaken(other), (_, { x, z }) => {
      const [dx, dz] = [x - from.x, z - from.z];
      const away = Math.hypot(dx, dz);
      const isAhead = dx * Math.sin(heading) + dz * Math.cos(heading) > away * WALKS_AHEAD;
      return isAhead ? away : Infinity;
    });
  }

  doorstep(id: string): Spot | null {
    const ticket = readTicket(id)!;
    const tram = this.#tramOf(ticket);
    return tram && tram.doors > OPEN ? kerbFor(tram.driven.mover!.route, tram.driven.mover!.called, ticket) : null;
  }

  lastStop(id: string): Spot {
    const ticket = readTicket(id)!;
    const route = this.#streets.routeOf(ticket.trip);
    return kerbFor(route, route.calls.length - 1, ticket);
  }

  isOver(id: string): boolean {
    if (!this.#streets.isOpen) return false;
    const mover = this.#tramOf(readTicket(id)!)?.driven.mover;
    if (!mover) return true;
    const stopsLeft = mover.route.calls.length - mover.called;
    return stopsLeft === 0 || (stopsLeft === 1 && isStanding(mover) && !isBoarding(mover));
  }

  #tramOf({ trip, run }: Ticket): Tram | null {
    return this.#trams.find(({ driven }) => driven.mover && driven.trip === trip && this.#streets.runOf(driven) === run) ?? null;
  }

  #pick(tram: Tram, isTaken: (id: string) => boolean, costOf: (ticket: Ticket, seat: TownSeat) => number): TownSeat | null {
    const { trip } = tram.driven;
    const run = this.#streets.runOf(tram.driven);
    let [best, least]: [TownSeat | null, number] = [null, Infinity];
    for (const [coach, { crew }] of TRAM_COACHES.entries()) for (const place of TRAM_PLACES[crew].keys()) {
      const ticket = { trip, run, coach, place };
      const seat = this.#seat(tram, ticket);
      const cost = isTaken(seat.id) ? Infinity : costOf(ticket, seat);
      if (cost < least) [best, least] = [seat, cost];
    }
    return best;
  }

  #seat({ coaches }: Tram, ticket: Ticket): TownSeat {
    const { ride, moved } = coaches[ticket.coach]!;
    const { ahead, side, yaw, height, posture } = placeOf(ticket);
    const [sin, cos] = [Math.sin(ride.yaw), Math.cos(ride.yaw)];
    return { id: idOf(ticket), x: ride.x + sin * ahead + cos * side, z: ride.z + cos * ahead - sin * side, yaw: ride.yaw + yaw, floor: ride.y + TRAM_FLOOR, height, posture, moved, rose: 0 };
  }
}
