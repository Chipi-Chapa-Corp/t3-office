import type { LateVehicle, StreetReport } from "@t3-office/protocol";
import type { Driven } from "./liveStreets.ts";
import type { Mover } from "./rules.ts";
import type { Service } from "./services.ts";

const IS_NEWS_FOR = 10;
const TRUSTS_FOR = 3;
const REMEMBERS_FOR = 3;
const CLOSES_PER_SECOND = 0.6;
const SHARE_OF_SPEED = 0.35;
const SAME_RUN = 1;
const OUT_OF_STEP = 4;
const IN_STEP = 0.3;
const STANDS_BELOW = 0.1;

interface Moment {
  readonly time: number;
  readonly places: readonly (number | null)[];
}

export class Accord {
  readonly #town: number;
  readonly #driven: readonly Driven[];
  readonly #services: readonly Service[];
  #past: Moment[] = [];
  #heard: StreetReport | null = null;

  constructor(driven: readonly Driven[], services: readonly Service[]) {
    this.#driven = driven;
    this.#services = services;
    this.#town = Math.round(services.reduce((sum, { at, vehicle, route }) => sum + at * (vehicle + 1) + route.path.length, 0));
  }

  report(time: number): StreetReport {
    const late = this.#driven.flatMap(({ mover, trip, setOff, isLate }, vehicle): LateVehicle[] => {
      if (!mover || !isLate) return [];
      const { at, speed, called, stood, granted } = mover;
      return [{ vehicle, trip, setOff, at, speed, called, stood, granted }];
    });
    return { town: this.#town, time, late };
  }

  hear(report: StreetReport): void {
    if (report.town === this.#town && report.late.every((late) => this.#isPossible(late))) this.#heard = report;
  }

  newsBefore(time: number): number | null {
    return this.#heard && time - this.#heard.time < IS_NEWS_FOR ? Math.min(time, this.#heard.time) : null;
  }

  forget(): void {
    this.#past = [];
  }

  remember(time: number): void {
    this.#past.push({ time, places: this.#driven.map(({ mover }) => mover && mover.at) });
    if (this.#past[0]!.time < time - REMEMBERS_FOR) this.#past.shift();
  }

  agree(now: number): void {
    const report = this.#heard;
    this.#heard = null;
    if (!report || now - report.time > IS_NEWS_FOR) return;
    const then = this.#past.findLast(({ time }) => time <= report.time);
    for (const vehicle of this.#driven) Object.assign(vehicle, { lateUntil: -Infinity, owes: 0, cleared: 0 });
    for (const late of report.late) {
      const vehicle = this.#driven[late.vehicle]!;
      const isSameRun = vehicle.trip === late.trip && Math.abs(vehicle.setOff - late.setOff) < SAME_RUN;
      if (then && isSameRun && !vehicle.mover) continue;
      const place = then?.places[late.vehicle] ?? null;
      if (then && isSameRun && vehicle.mover && place !== null) {
        vehicle.owes = late.at - place - late.speed * (report.time - then.time);
      } else this.#place(vehicle, late);
      vehicle.isLate = true;
      vehicle.cleared = late.granted;
      vehicle.standsElsewhere = late.speed < STANDS_BELOW;
      vehicle.lateUntil = report.time + TRUSTS_FOR;
    }
  }

  #isPossible({ vehicle, trip, at, called, granted }: LateVehicle): boolean {
    const service = this.#services[trip];
    if (service?.vehicle !== vehicle) return false;
    const { path, calls, gates } = service.route;
    return at <= path.length && called <= calls.length && granted <= gates.length;
  }

  #place(vehicle: Driven, { trip, setOff, at, speed, called, stood, granted }: LateVehicle): void {
    const { route, build } = this.#services[trip]!;
    vehicle.mover = { route, build, cruise: build.cruise, alarm: 0, waited: 0, passing: [], hasMetSomeone: false, segment: route.segmentAt(at), at, speed, called, stood, granted };
    Object.assign(vehicle, { trip, setOff, isPlaced: false, waited: 0, creepsTo: 0 });
  }
}

export const isBehindOthers = ({ owes }: Driven) => owes > OUT_OF_STEP;
export const waitsForOthers = ({ owes, standsElsewhere }: Driven) => owes < (standsElsewhere ? IN_STEP : -OUT_OF_STEP);

export function settle(vehicle: Driven, mover: Mover, dt: number): void {
  const most = mover.speed * SHARE_OF_SPEED * dt;
  const step = Math.max(-most, Math.min(most, vehicle.owes * CLOSES_PER_SECOND * dt));
  mover.at += step;
  mover.segment = mover.route.segmentAt(mover.at);
  vehicle.owes -= step;
}
