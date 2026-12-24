import type { Route } from "./route.ts";
import { advance, type Build, enter, findTraffic, LIGHTS_CYCLE, type Mover } from "./rules.ts";
import type { Streets } from "./streets.ts";

export const PERIOD = LIGHTS_CYCLE * 10;
const TICK = 0.1;
const TICKS_PER_SAMPLE = 2;
const SAMPLE_SECONDS = TICK * TICKS_PER_SAMPLE;
const PERIOD_TICKS = Math.round(PERIOD / TICK);
const ENTRY_ROOM = 3;
const SAME_PLACE = 0.05;
const MOST_PERIODS = 12;
const STEEPEST_WITHOUT_TURNING_BACK = 3;

export interface Departure {
  readonly route: Route;
  readonly build: Build;
  readonly at: number;
}

export interface Reading {
  readonly at: number;
  readonly speed: number;
  readonly granted: number;
  readonly called: number;
  readonly stood: number;
}

interface Running {
  readonly mover: Mover;
  log: number[] | null;
  readonly departure: number;
}

interface Standing {
  readonly departure: number;
  readonly at: number;
}

const isSame = (one: Standing, other: Standing) => one.departure === other.departure && Math.abs(one.at - other.at) < SAME_PLACE;
const isAlike = (some: readonly Standing[], others: readonly Standing[]) => some.length > 0 && some.length === others.length && some.every((one, i) => isSame(one, others[i]!));

const FIELDS = 5;

export class Recording {
  readonly seconds: number;
  readonly arrivals: readonly number[];

  constructor(readonly log: Float32Array) {
    this.seconds = (log.length / FIELDS - 1) * SAMPLE_SECONDS;
    const arrivals: number[] = [];
    for (let i = 0; i < log.length; i += FIELDS) if (log[i + FIELDS - 1]! > 0) arrivals[log[i + FIELDS - 2]!] ??= (i / FIELDS) * SAMPLE_SECONDS;
    this.arrivals = arrivals;
  }

  read(sinceSec: number): Reading {
    const position = Math.min(sinceSec, this.seconds - 1e-3) / SAMPLE_SECONDS;
    const i = Math.floor(position);
    const t = position - i;
    const field = (sample: number, k: number) => this.log[(i + sample) * FIELDS + k]!;
    const [at0, at1, v0, v1] = [field(0, 0), field(1, 0), field(0, 1) * SAMPLE_SECONDS, field(1, 1) * SAMPLE_SECONDS];
    const u = 1 - t;
    const steepest = (at1 - at0) * STEEPEST_WITHOUT_TURNING_BACK;
    const stood = field(0, 4);
    return {
      at: at0 * (1 + 2 * t) * u * u + Math.min(v0, steepest) * t * u * u + at1 * t * t * (3 - 2 * t) - Math.min(v1, steepest) * t * t * u,
      speed: (v0 * u + v1 * t) / SAMPLE_SECONDS,
      granted: field(0, 2),
      called: field(0, 3),
      stood: stood > 0 ? stood + t * SAMPLE_SECONDS : 0,
    };
  }
}

export class Timetable {
  readonly #streets: Streets;
  readonly #departures: readonly Departure[];
  readonly #leaving = new Map<number, number[]>();
  readonly #recordings: (Recording | null)[];
  #running: Running[] = [];
  #movers: Mover[] = [];
  #tick = -1;
  #periods = 0;
  #lastPeriods: readonly (readonly Standing[])[] = [];
  readonly #cancelled = new Set<number>();
  #isRepeating = false;

  constructor(streets: Streets, departures: readonly Departure[]) {
    this.#streets = streets;
    this.#departures = departures;
    this.#recordings = departures.map(() => null);
    departures.forEach(({ at }, departure) => {
      const tick = (Math.round(at / SAMPLE_SECONDS) * TICKS_PER_SAMPLE) % PERIOD_TICKS;
      this.#leaving.set(tick, [...(this.#leaving.get(tick) ?? []), departure]);
    });
  }

  get recordings(): readonly (Recording | null)[] | null {
    return this.#isRepeating && this.#running.every(({ log }) => log === null) ? this.#recordings : null;
  }

  rehearse(seconds: number): void {
    for (let i = 0; i < seconds / TICK && !this.recordings; i += 1) this.#step();
  }

  #step(): void {
    this.#tick = (this.#tick + 1) % PERIOD_TICKS;
    if (this.#tick === 0) this.#startPeriod();
    for (const departure of this.#leaving.get(this.#tick) ?? []) {
      const { route, build } = this.#departures[departure]!;
      const mover = enter(route, build, this.#movers);
      if (!this.#isRepeating) this.#recordings[departure] = null;
      if (this.#cancelled.has(departure)) continue;
      if (findTraffic(mover, this.#movers).some(({ room }) => room < ENTRY_ROOM)) continue;
      this.#running.push({ mover, departure, log: this.#isRepeating ? null : [] });
      this.#movers.push(mover);
    }
    const isSampled = this.#tick % TICKS_PER_SAMPLE === 0;
    let hasArrived = false;
    for (const { mover, log } of this.#running) {
      advance(this.#streets, mover, this.#movers, findTraffic(mover, this.#movers), this.#tick * TICK, TICK);
      if (log && isSampled) log.push(mover.at, mover.speed, mover.granted, mover.called, mover.stood);
      hasArrived ||= mover.at >= mover.route.path.length;
    }
    if (hasArrived) this.#clearArrived();
  }

  #startPeriod(): void {
    const standing = this.#running.map(({ departure, mover: { at } }): Standing => ({ departure, at }));
    this.#periods += 1;
    const [last = [], oneBefore = []] = this.#lastPeriods;
    this.#isRepeating = this.#periods > MOST_PERIODS || isAlike(standing, last);
    this.#lastPeriods = [standing, last];
    if (!this.#isRepeating && isAlike(standing, oneBefore)) this.#cancelOneOf(standing, last);
    if (!this.#isRepeating) for (const running of this.#running) running.log = null;
  }

  #cancelOneOf(standing: readonly Standing[], last: readonly Standing[]): void {
    const wavering = [...standing, ...last].find((one) => ![standing, last].every((period) => period.some((other) => isSame(one, other))))!;
    this.#cancelled.add(wavering.departure);
    this.#lastPeriods = [];
  }

  #clearArrived(): void {
    this.#running = this.#running.filter(({ mover, log, departure }) => {
      if (mover.at < mover.route.path.length) return true;
      if (log) this.#recordings[departure] = new Recording(new Float32Array(log));
      return false;
    });
    this.#movers = this.#running.map(({ mover }) => mover);
  }
}
