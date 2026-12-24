import { type Lead, type MovingPose, drive } from "../../driving.ts";
import type { CabJob, Collider, LateVehicle, StreetReport } from "@t3-office/protocol";
import { Accord, isBehindOthers, settle, waitsForOthers } from "./accord.ts";
import { Detours, findStrays, mustWait, roomToWait, strays } from "./detours.ts";
import { Askings, CrossingWatch, findHazard, findHazards, findSpans, type Hazard, type Span, STEERS_ROUND, toHazards } from "./hazards.ts";
import { Route } from "./route.ts";
import { advance, asideFor, type Build, enter, findTraffic, isBarred, isStanding, lookAround, mayPullOut, type Mover } from "./rules.ts";
import type { Roster, VehicleName } from "./services.ts";
import type { BayName, Streets } from "./streets.ts";
import { PERIOD, type Reading, Recording } from "./timetable.ts";
import type { Rehearse } from "./trafficPlan.ts";
import { CAB_PACE, journeyOf, takeOver } from "./wayfinding.ts";

const LONGEST_STEP = 0.1;
export const LONGEST_GAP = 2;
const REMEMBERS_SECONDS = 45;
const SETTLES_SECONDS = 15;
const NOTICEABLE = 0.5;
const ENTERS_WITHIN = 0.5;
const ENTRY_ROOM = 2;
const HASTE = 0.4;
const HASTE_FROM = 8;
const FASTEST = 14.3;
const CLOSES_PER_SECOND = 1.2;
const ASIDE_RATE = 4;
const STEEPEST_DRIFT = 0.3;
const DRIFTS_OVER = 2;
export const PATIENCE_SECONDS = 8;
const MAKES_WAY_SECONDS = 1.5;
const HELD_WITHIN = 2.5;
const CREEPS_WITHIN = 11;
const STANDS_BELOW = 0.2;
const WALKING_PACE = 1.3;
const ON_TIME = { place: 0.02, speed: 0.03 } as const;

const ENTERS_WHILE = 3;
const AT_WILL = { speed: Infinity, called: 0 } as const;

export interface Hire {
  readonly job: CabJob;
  readonly route: Route;
}

export interface Driven {
  readonly name: VehicleName;
  readonly build: Build;
  mover: Mover | null;
  isHired: boolean;
  trip: number;
  setOff: number;
  isLate: boolean;
  lateUntil: number;
  owes: number;
  cleared: number;
  standsElsewhere: boolean;
  braking: number;
  aside: number;
  drift: number;
  isPassing: boolean;
  isPlaced: boolean;
  waited: number;
  creepsTo: number;
}

export interface Surroundings {
  readonly people: readonly MovingPose[];
  readonly vehicles: readonly MovingPose[];
  readonly things: readonly Collider[];
  readonly parked: readonly Collider[];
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
  readonly streets: Streets;
  readonly #hires = new Map<number, Hire>();
  readonly #roster: Roster;
  readonly #trips: readonly (readonly number[])[];
  readonly #detours: Detours;
  readonly #spans = new WeakMap<Route, readonly Span[]>();
  readonly #unmeasured: Route[];
  readonly #askings = new Askings();
  readonly #accord: Accord;
  #rehearse: Rehearse | null;
  #recordings: readonly (Recording | null)[] | null = null;
  #watch: CrossingWatch;
  #time = Number.NEGATIVE_INFINITY;

  constructor(streets: Streets, roster: Roster, rehearse: Rehearse) {
    this.streets = streets;
    this.#roster = roster;
    this.#rehearse = rehearse;
    this.#trips = this.#roster.vehicles.map((_, index) => this.#roster.services.flatMap(({ vehicle }, i) => (vehicle === index ? [i] : [])));
    this.#detours = new Detours(streets.plan.roads);
    this.#watch = new CrossingWatch(streets.plan.crossings);
    this.#unmeasured = [...new Set(roster.services.map(({ route }) => route))];
    this.driven = this.#roster.vehicles.map(({ name, build }): Driven => ({ name, build, mover: null, isHired: false, trip: -1, setOff: 0, isLate: false, lateUntil: -Infinity, owes: 0, cleared: 0, standsElsewhere: false, braking: 0, aside: 0, drift: 0, isPassing: false, isPlaced: false, waited: 0, creepsTo: 0 }));
    this.#accord = new Accord(this.driven, this.#roster.services, (late) => this.#routeOf(late));
  }

  get isOpen(): boolean {
    return this.#recordings !== null;
  }

  routeOf(trip: number): Route {
    return this.#roster.services[trip]!.route;
  }

  get town(): number {
    return this.#accord.town;
  }

  hireOf(vehicle: number): Hire | null {
    const hire = this.#hires.get(vehicle);
    return hire && this.driven[vehicle]!.isHired ? hire : null;
  }

  hire(job: CabJob): void {
    const vehicle = this.driven[job.vehicle];
    if (job.town !== this.town || !vehicle || this.#hires.get(job.vehicle)?.job.number === job.number) return;
    const route = new Route(Route.plan(this.streets, journeyOf(job)));
    this.#hires.set(job.vehicle, { job, route });
    const isEntering = Math.abs(this.#time - job.time) < ENTERS_WHILE;
    if (!vehicle.mover && !isEntering) return;
    const mover = vehicle.mover ? takeOver(vehicle.mover, route, job) : { ...enter(route, vehicle.build), cruise: vehicle.build.cruise * CAB_PACE, at: job.at, speed: job.speed };
    Object.assign(vehicle, { mover, isHired: true, trip: job.number, setOff: 0, isLate: true, owes: 0, cleared: 0, waited: 0, creepsTo: 0 });
  }

  #routeOf({ vehicle, isHired, trip }: LateVehicle): Route | null {
    if (isHired) {
      const hire = this.#hires.get(vehicle);
      return hire?.job.number === trip ? hire.route : null;
    }
    const service = this.#roster.services[trip];
    return service?.vehicle === vehicle && !this.driven[vehicle]!.isHired ? service.route : null;
  }

  idOf(vehicle: Driven): string {
    return vehicle.isHired ? `cab-${this.driven.indexOf(vehicle)}` : `trip-${vehicle.trip}-${this.runOf(vehicle)}`;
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
    this.#rehearse?.(this.streets.plan, (log) => {
      this.#recordings = log.map((entry) => entry && new Recording(entry));
    });
    this.#rehearse = null;
  }

  report(): StreetReport | null {
    return this.#recordings && this.#accord.report(this.#time);
  }

  hear(report: StreetReport): void {
    this.#accord.hear(report);
  }

  follow(clockSec: number, { people, vehicles, things, parked }: Surroundings): void {
    this.#askOnce();
    if (!this.#recordings) return;
    this.#detours.look(things, parked);
    const hazards = toHazards([...people, ...vehicles], this.streets.plan.roads);
    if (Math.abs(clockSec - this.#time) > LONGEST_GAP) {
      const from = this.#accord.newsBefore(clockSec) ?? clockSec - (hazards.length > 0 ? REMEMBERS_SECONDS : 0);
      this.#openAt(from - (from < clockSec ? SETTLES_SECONDS : LONGEST_STEP), this.#recordings);
      this.#runTo(from, this.#recordings, [], []);
      this.#accord.forget();
    }
    this.#accord.agree(this.#time);
    this.#runTo(clockSec, this.#recordings, people, hazards);
    const next = this.#unmeasured.pop();
    if (next) this.#spansOf(next);
  }

  #runTo(time: number, recordings: readonly (Recording | null)[], people: Surroundings["people"], hazards: readonly Hazard[]): void {
    while (this.#time < time) {
      const dt = Math.min(LONGEST_STEP, time - this.#time);
      this.#time += dt;
      this.#watch.update(people, dt);
      this.#step(recordings, hazards, dt);
      this.#accord.remember(this.#time);
    }
  }

  #openAt(time: number, recordings: readonly (Recording | null)[]): void {
    this.#time = time;
    this.#accord.forget();
    this.#watch = new CrossingWatch(this.streets.plan.crossings);
    for (const vehicle of this.driven) if (!vehicle.isHired) vehicle.mover = null;
    this.#seat(recordings, true);
  }

  #step(recordings: readonly (Recording | null)[], hazards: readonly Hazard[], dt: number): void {
    this.#seat(recordings, false);
    const asked = this.#askings.stillThere(hazards);
    const running = this.driven.filter((vehicle): vehicle is Occupied => vehicle.mover !== null);
    const movers = running.map(({ mover }) => mover);
    const astray = running.filter(strays).map(({ mover }) => mover);
    const swerving = running.filter(({ mover, isPassing, creepsTo }) => mover.build.hugsKerb && (isPassing || mover.at < creepsTo)).map(({ mover }) => mover);
    const late = running.filter(({ isLate }) => isLate).map(({ mover }) => mover);
    for (const vehicle of running) {
      const { mover, trip, setOff, isHired } = vehicle;
      const { route } = mover;
      const recording = isHired ? null : recordings[trip]!;
      const since = this.#time - setOff;
      const isOver = recording !== null && since >= recording.seconds;
      const reading = recording?.read(since) ?? { ...mover, ...AT_WILL };
      const before = { at: mover.at, speed: mover.speed };
      const isBeside = this.#losePatience(vehicle, hazards, asked, dt);
      const isLateElsewhere = this.#time < vehicle.lateUntil;
      const isCatchingUp = isLateElsewhere && isBehindOthers(vehicle);
      const isCreeping = isBeside && !mover.build.hugsKerb;
      const leads: Lead[] = [...findHazards(mover, hazards, asked), ...(this.#watch.isBusy ? this.#watch.findStops(mover, this.#spansOf(route)) : [])];
      const detour = this.#detours.find(mover);
      const isClear = detour !== null && (vehicle.isPassing || !mustWait(detour, mover, movers));
      vehicle.isPassing = isClear && detour.share > 0;
      if (detour && !isClear) leads.push({ room: Math.max(0, roomToWait(detour)), speed: 0 });
      leads.push(...findStrays(mover, astray), ...findTraffic(mover, swerving, false));
      if (detour) leads.push(...findTraffic(mover, movers.filter(({ build }) => build.hugsKerb), false));
      if (late.length > 0 && !isCatchingUp) leads.push(...findTraffic(mover, late), ...isBarred(this.streets, mover, late));
      if (!isCatchingUp && isStanding(mover) && mover.route.calls[mover.called]!.isAside && !mayPullOut(mover, late)) leads.push({ room: 0, speed: 0 });
      const isHeld = isOver || isCreeping || (leads.length > 0 && isHeldBack(mover, reading, leads, dt));
      vehicle.isLate ||= isHeld && !isOver;
      if (vehicle.isLate) {
        const lag = isOver ? HASTE_FROM : reading.at - mover.at;
        if (!isCatchingUp) leads.push(...findTraffic(mover, movers));
        advance(this.streets, mover, movers, leads, this.#time, dt, {
          haste: Math.min(1 + HASTE * Math.min(1, Math.max(0, lag) / HASTE_FROM), FASTEST / mover.build.cruise),
          fastest: isLateElsewhere && waitsForOthers(vehicle) ? 0 : isCreeping ? WALKING_PACE : isOver || isLateElsewhere ? Infinity : Math.max(0, reading.speed + lag * CLOSES_PER_SECOND),
          cleared: isLateElsewhere ? vehicle.cleared : null,
        });
        settle(vehicle, mover, dt);
        const isOnTime = reading.at >= before.at && Math.abs(reading.at - mover.at) < ON_TIME.place && Math.abs(reading.speed - mover.speed) < ON_TIME.speed;
        if (!isLateElsewhere && !isHeld && isOnTime && reading.called >= mover.called) vehicle.isLate = false;
      }
      if (!vehicle.isLate) {
        Object.assign(mover, reading, { segment: route.segmentAt(reading.at) });
        lookAround(mover, movers);
      }
      vehicle.braking = (before.speed - mover.speed) / dt;
      steerAside(vehicle, detour && vehicle.isPassing ? detour.aside * detour.share : asideFor(mover) + (isBeside && !isCreeping ? STEERS_ROUND : 0), dt);
      if (mover.at >= route.path.length - 0.1 || (isOver && !vehicle.isLate)) Object.assign(vehicle, { mover: null, isHired: false });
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
    this.driven.forEach((vehicle, index) => {
      if (vehicle.mover) return;
      const trip = this.#trips[index]!.find((i) => wrap(this.#time - this.#roster.services[i]!.at) < Math.min(isOpening ? Infinity : ENTERS_WITHIN, recordings[i]?.seconds ?? 0));
      if (trip === undefined) return;
      const { route, build, at } = this.#roster.services[trip]!;
      const since = wrap(this.#time - at);
      const reading = recordings[trip]!.read(since);
      const mover: Mover = { route, build, cruise: build.cruise, alarm: 0, waited: 0, passing: [], hasMetSomeone: false, segment: route.segmentAt(reading.at), ...reading };
      const others = this.driven.flatMap((other) => other.mover ?? []);
      if (!isOpening && findTraffic(mover, others).some(({ room }) => room < ENTRY_ROOM)) return;
      Object.assign(vehicle, { mover, trip, setOff: this.#time - since, isLate: false, isPlaced: false, owes: 0, cleared: 0, waited: 0, creepsTo: 0 });
    });
  }

  #spansOf(route: Route): readonly Span[] {
    const spans = this.#spans.get(route) ?? findSpans(route, this.streets.plan.crossings);
    this.#spans.set(route, spans);
    return spans;
  }
}

function steerAside(vehicle: Occupied, aside: number, dt: number): void {
  const { speed } = vehicle.mover;
  if (!vehicle.isPlaced) {
    Object.assign(vehicle, { aside, drift: 0, isPlaced: true });
    return;
  }
  const furthest = speed * dt * STEEPEST_DRIFT;
  if (furthest === 0) return;
  const shift = Math.max(-furthest, Math.min(furthest, (aside - vehicle.aside) * Math.min(1, dt * ASIDE_RATE)));
  vehicle.aside += shift;
  vehicle.drift += (Math.atan(shift / dt / speed) - vehicle.drift) * Math.min(1, (speed * dt) / DRIFTS_OVER);
}

function isHeldBack({ speed, build }: Mover, reading: Reading, leads: readonly Lead[], dt: number): boolean {
  const held = { speed, cruise: build.cruise * (1 + HASTE), alarm: 0 };
  drive(held, leads, dt);
  return (held.speed - reading.speed) / dt < -NOTICEABLE;
}
