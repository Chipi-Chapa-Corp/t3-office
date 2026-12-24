import { type Lead, type MovingPose, drive } from "../../driving.ts";
import type { Collider } from "@t3-office/protocol";
import type { Quad } from "../plan.ts";
import { Detours, findStrays, mustWait, roomToWait, strays } from "./detours.ts";
import { Askings, CrossingWatch, findHazard, findHazards, findSpans, type Hazard, type Span, STEERS_ROUND, toHazards } from "./hazards.ts";
import type { Route } from "./route.ts";
import { advance, asideFor, type Build, findTraffic, isBarred, isStanding, lookAround, mayPullOut, type Mover } from "./rules.ts";
import type { Roster, VehicleName } from "./services.ts";
import type { BayName, Streets } from "./streets.ts";
import { PERIOD, type Reading, Recording } from "./timetable.ts";
import type { Rehearse } from "./trafficPlan.ts";
import { TRAM } from "../vehicles/catalog.ts";

const LONGEST_STEP = 0.1;
export const LONGEST_GAP = 2;
const REMEMBERS_SECONDS = 45;
const NOTICEABLE = 0.5;
const ENTERS_WITHIN = 0.5;
const ENTRY_ROOM = 2;
const MOST_LATE = 8;
export const SEEN_WITHIN = 70;
const HASTE = 0.4;
const HASTE_FROM = 8;
const CLOSES_PER_SECOND = 1.2;
export const PATIENCE_SECONDS = 8;
const MAKES_WAY_SECONDS = 1.5;
const HELD_WITHIN = 2.5;
const CREEPS_WITHIN = 11;
const STANDS_BELOW = 0.2;
const WALKING_PACE = 1.3;
const ON_TIME = { place: 0.02, speed: 0.03 } as const;

export interface Driven {
  readonly name: VehicleName;
  readonly build: Build;
  mover: Mover | null;
  trip: number;
  setOff: number;
  isLate: boolean;
  braking: number;
  aside: number;
  isPassing: boolean;
  waited: number;
  creepsTo: number;
}

export interface Surroundings {
  readonly people: readonly MovingPose[];
  readonly vehicles: readonly MovingPose[];
  readonly things: readonly Collider[];
}

interface Place {
  readonly x: number;
  readonly z: number;
}

type Occupied = Driven & { mover: Mover };

export interface Visit {
  readonly since: number;
  readonly hold: number;
  readonly isHere: boolean;
}

const wrap = (time: number) => ((time % PERIOD) + PERIOD) % PERIOD;

export class LiveStreets {
  readonly driven: readonly Driven[];
  readonly #streets: Streets;
  readonly #roads: readonly Quad[];
  readonly #roster: Roster;
  readonly #trips: readonly (readonly number[])[];
  readonly #detours: Detours;
  readonly #spans = new Map<Route, readonly Span[]>();
  readonly #askings = new Askings();
  #rehearse: Rehearse | null;
  #recordings: readonly (Recording | null)[] | null = null;
  #watch: CrossingWatch;
  #time = Number.NEGATIVE_INFINITY;
  #onlookers: readonly Place[] = [];

  constructor(streets: Streets, roads: readonly Quad[], roster: Roster, rehearse: Rehearse) {
    this.#streets = streets;
    this.#roads = roads;
    this.#roster = roster;
    this.#rehearse = rehearse;
    this.#trips = this.#roster.vehicles.map((_, index) => this.#roster.services.flatMap(({ vehicle }, i) => (vehicle === index ? [i] : [])));
    this.#detours = new Detours(roads);
    this.#watch = new CrossingWatch(streets.plan.crossings);
    this.driven = this.#roster.vehicles.map(({ name, build }): Driven => ({ name, build, mover: null, trip: -1, setOff: 0, isLate: false, braking: 0, aside: 0, isPassing: false, waited: 0, creepsTo: 0 }));
  }

  get isOpen(): boolean {
    return this.#recordings !== null;
  }

  routeOf(trip: number): Route {
    return this.#roster.services[trip]!.route;
  }

  runOf({ trip, setOff }: Driven): number {
    return Math.round((setOff - this.#roster.services[trip]!.at) / PERIOD);
  }

  dueIn(name: VehicleName, lane: number, call: number): number {
    const waits = this.#roster.services.flatMap(({ at, vehicle, route }, trip) => {
      const arrival = this.#recordings?.[trip]?.arrivals[call];
      if (arrival === undefined || this.driven[vehicle]!.name !== name || route.segments[0]!.id !== `${lane}/0`) return [];
      const { mover, trip: running } = this.driven[vehicle]!;
      const wait = wrap(at + arrival - this.#time);
      const isOverdue = mover !== null && running === trip && mover.called === call && !isStanding(mover) && wait > PERIOD / 2;
      return [isOverdue ? 0 : wait];
    });
    return Math.min(...waits);
  }

  visit(bay: BayName): Visit | null {
    const trip = this.#roster.services.findIndex(({ route }) => route.segments.some(({ id }) => id.startsWith(`${bay}=`)));
    const recording = this.#recordings?.[trip];
    if (!recording) return null;
    const { at, route } = this.#roster.services[trip]!;
    const { mover } = this.driven[this.#roster.services[trip]!.vehicle]!;
    return { since: wrap(this.#time - at - recording.arrivals[0]!), hold: route.calls[0]!.hold, isHere: mover !== null && mover.route === route && isStanding(mover) };
  }

  #askOnce(): void {
    this.#rehearse?.(this.#streets.plan, (log) => {
      this.#recordings = log.map((entry) => entry && new Recording(entry));
    });
    this.#rehearse = null;
  }

  follow(clockSec: number, viewer: Place, { people, vehicles, things }: Surroundings): void {
    this.#askOnce();
    this.#onlookers = [viewer, ...people, ...vehicles];
    if (!this.#recordings) return;
    this.#detours.look(things);
    const hazards = toHazards([...people, ...vehicles], this.#roads);
    if (Math.abs(clockSec - this.#time) > LONGEST_GAP) this.#openAt(clockSec - (hazards.length > 0 ? REMEMBERS_SECONDS : LONGEST_STEP), this.#recordings);
    while (this.#time < clockSec) {
      const dt = Math.min(LONGEST_STEP, clockSec - this.#time);
      this.#time += dt;
      this.#watch.update(people, dt);
      this.#step(this.#recordings, hazards, dt);
    }
  }

  #openAt(time: number, recordings: readonly (Recording | null)[]): void {
    this.#time = time;
    this.#watch = new CrossingWatch(this.#streets.plan.crossings);
    for (const vehicle of this.driven) vehicle.mover = null;
    this.#seat(recordings, true);
  }

  #step(recordings: readonly (Recording | null)[], hazards: readonly Hazard[], dt: number): void {
    const { services } = this.#roster;
    this.#seat(recordings, false);
    const asked = this.#askings.stillThere(hazards);
    const running = this.driven.filter((vehicle): vehicle is Occupied => vehicle.mover !== null);
    const movers = running.map(({ mover }) => mover);
    const astray = running.filter(strays).map(({ mover }) => mover);
    const swerving = running.filter(({ mover, isPassing, creepsTo }) => mover.build.hugsKerb && (isPassing || mover.at < creepsTo)).map(({ mover }) => mover);
    const late = running.filter(({ isLate }) => isLate).map(({ mover }) => mover);
    for (const vehicle of running) {
      const { mover, trip, setOff } = vehicle;
      const service = services[trip]!;
      const recording = recordings[trip]!;
      const since = this.#time - setOff;
      const isOver = since >= recording.seconds;
      const reading = recording.read(since);
      if (vehicle.isLate && !isOver && this.#isOutOfSight(service.route, mover.at) && this.#mayAppear(mover, reading.at, movers)) {
        Object.assign(mover, reading, { segment: service.route.segmentAt(reading.at) });
        vehicle.isLate = false;
      }
      const before = { at: mover.at, speed: mover.speed };
      const isBeside = this.#losePatience(vehicle, hazards, asked, dt);
      const isCreeping = isBeside && !mover.build.hugsKerb;
      const leads: Lead[] = [...findHazards(mover, hazards, asked), ...(this.#watch.isBusy ? this.#watch.findStops(mover, this.#spansOf(service.route)) : [])];
      const detour = this.#detours.find(mover);
      const isClear = detour !== null && (vehicle.isPassing || !mustWait(detour, mover, movers));
      vehicle.isPassing = isClear && detour.share > 0;
      if (detour && !isClear) leads.push({ room: Math.max(0, roomToWait(detour)), speed: 0 });
      leads.push(...findStrays(mover, astray), ...findTraffic(mover, swerving, false));
      if (detour) leads.push(...findTraffic(mover, movers.filter(({ build }) => build.hugsKerb), false));
      if (late.length > 0) leads.push(...findTraffic(mover, late), ...isBarred(this.#streets, mover, late));
      if (isStanding(mover) && mover.route.calls[mover.called]!.isAside && !mayPullOut(mover, late)) leads.push({ room: 0, speed: 0 });
      const isHeld = isOver || isCreeping || (leads.length > 0 && isHeldBack(mover, reading, leads, dt));
      vehicle.isLate ||= isHeld && !isOver;
      if (vehicle.isLate) {
        const lag = isOver ? HASTE_FROM : reading.at - mover.at;
        leads.push(...findTraffic(mover, movers));
        advance(this.#streets, mover, movers, leads, this.#time, dt, {
          haste: 1 + HASTE * Math.min(1, Math.max(0, lag) / HASTE_FROM),
          fastest: isCreeping ? WALKING_PACE : isOver ? Infinity : Math.max(0, reading.speed + lag * CLOSES_PER_SECOND),
        });
        const isOnTime = reading.at >= before.at && Math.abs(reading.at - mover.at) < ON_TIME.place && Math.abs(reading.speed - mover.speed) < ON_TIME.speed;
        if (!isHeld && isOnTime && reading.called >= mover.called) vehicle.isLate = false;
      }
      if (!vehicle.isLate) {
        Object.assign(mover, reading, { segment: service.route.segmentAt(reading.at) });
        lookAround(mover, movers);
      }
      vehicle.braking = (before.speed - mover.speed) / dt;
      vehicle.aside = detour && vehicle.isPassing ? detour.aside * detour.share : asideFor(mover) + (isBeside && !isCreeping ? STEERS_ROUND : 0);
      if (mover.at >= service.route.path.length - 0.1 || (isOver && !vehicle.isLate)) (vehicle as Driven).mover = null;
    }
  }

  #losePatience(vehicle: Occupied, hazards: readonly Hazard[], asked: ReadonlySet<Hazard>, dt: number): boolean {
    const { mover } = vehicle;
    const met = hazards.flatMap((hazard) => {
      const lead = findHazard(mover, hazard);
      return lead ? [{ hazard, room: lead.room, isPassable: asked.has(hazard) || (mover.build.hugsKerb && !hazard.isOnRoad) }] : [];
    });
    if (met.some(({ room, isPassable }) => isPassable && room < CREEPS_WITHIN)) vehicle.creepsTo = mover.at + mover.build.length;
    const inTheWay = met.filter(({ room, isPassable }) => !isPassable && room < HELD_WITHIN);
    vehicle.waited = inTheWay.length === 0 ? 0 : vehicle.waited + (mover.speed < STANDS_BELOW ? dt : 0);
    if (vehicle.waited > PATIENCE_SECONDS + MAKES_WAY_SECONDS) this.#askings.add(inTheWay.flatMap(({ hazard }) => (hazard.isOnRoad ? [] : [hazard])));
    return mover.at < vehicle.creepsTo;
  }

  #seat(recordings: readonly (Recording | null)[], isOpening: boolean): void {
    const isJammed = !isOpening && this.driven.filter(({ mover, isLate }) => mover && isLate).length > MOST_LATE;
    this.driven.forEach((vehicle, index) => {
      if (vehicle.mover || (isJammed && vehicle.name !== TRAM)) return;
      const trip = this.#trips[index]!.find((i) => wrap(this.#time - this.#roster.services[i]!.at) < (recordings[i]?.seconds ?? 0));
      if (trip === undefined) return;
      const { route, build, at } = this.#roster.services[trip]!;
      const since = wrap(this.#time - at);
      const isDone = trip === vehicle.trip && Math.abs(this.#time - since - vehicle.setOff) < ENTERS_WITHIN;
      if (isDone && !isOpening) return;
      const reading = recordings[trip]!.read(since);
      const mover: Mover = { route, build, cruise: build.cruise, alarm: 0, waited: 0, passing: [], hasMetSomeone: false, segment: route.segmentAt(reading.at), ...reading };
      const others = this.driven.flatMap((other) => other.mover ?? []);
      if (!isOpening && (since < ENTERS_WITHIN ? findTraffic(mover, others).some(({ room }) => room < ENTRY_ROOM) : !this.#mayAppear(mover, reading.at, others))) return;
      Object.assign(vehicle, { mover, trip, setOff: this.#time - since, isLate: false, waited: 0, creepsTo: 0 });
    });
  }

  #isOutOfSight({ path }: Route, at: number): boolean {
    const { x, z } = path.pointAt(at);
    return this.#onlookers.every((onlooker) => Math.hypot(onlooker.x - x, onlooker.z - z) > SEEN_WITHIN);
  }

  #mayAppear(me: Mover, at: number, others: readonly Mover[]): boolean {
    const { x, z } = me.route.path.pointAt(at);
    const isFree = (other: Mover) => {
      const spot = other.route.path.pointAt(other.at);
      return other === me || Math.hypot(spot.x - x, spot.z - z) > (me.build.length + other.build.length) / 2 + ENTRY_ROOM;
    };
    return this.#isOutOfSight(me.route, at) && others.every(isFree);
  }

  #spansOf(route: Route): readonly Span[] {
    const spans = this.#spans.get(route) ?? findSpans(route, this.#streets.plan.crossings);
    this.#spans.set(route, spans);
    return spans;
  }
}

function isHeldBack({ speed, build }: Mover, reading: Reading, leads: readonly Lead[], dt: number): boolean {
  const held = { speed, cruise: build.cruise * (1 + HASTE), alarm: 0 };
  drive(held, leads, dt);
  return (held.speed - reading.speed) / dt < -NOTICEABLE;
}
