import type { LateVehicle, StreetReport } from "@t3-office/protocol";
import type { Driven } from "./liveStreets.ts";
import type { Mover } from "./rules.ts";
import type { Route } from "./route.ts";
import type { Service } from "./services.ts";
import { CAB_PACE } from "./wayfinding.ts";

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
  readonly town: number;
  readonly #driven: readonly Driven[];
  readonly #routeOf: (late: LateVehicle) => Route | null;
  #past: Moment[] = [];
  #heard: StreetReport | null = null;

  constructor(driven: readonly Driven[], services: readonly Service[], routeOf: (late: LateVehicle) => Route | null) {
    this.#driven = driven;
    this.#routeOf = routeOf;
    this.town = Math.round(services.reduce((sum, { at, vehicle, route }) => sum + at * (vehicle + 1) + route.path.length, 0));
  }

  report(time: number): StreetReport {
    const late = this.#driven.flatMap(({ mover, isHired, trip, setOff, isLate }, vehicle): LateVehicle[] => {
      if (!mover || !isLate) return [];
      const { at, speed, called, stood, granted } = mover;
      return [{ vehicle, isHired, trip, setOff, at, speed, called, stood, granted }];
    });
    return { town: this.town, time, late };
  }

  hear(report: StreetReport): void {
    if (report.town === this.town) this.#heard = { ...report, late: report.late.filter((late) => this.#isPossible(late)) };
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
      const isSameRun = vehicle.isHired === late.isHired && vehicle.trip === late.trip && Math.abs(vehicle.setOff - late.setOff) < SAME_RUN;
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

  #isPossible(late: LateVehicle): boolean {
    const route = this.#routeOf(late);
    return route !== null && late.at <= route.path.length && late.called <= route.calls.length && late.granted <= route.gates.length;
  }

  #place(vehicle: Driven, late: LateVehicle): void {
    const { isHired, trip, setOff, at, speed, called, stood, granted } = late;
    const [route, { build }] = [this.#routeOf(late)!, vehicle];
    vehicle.mover = { route, build, cruise: build.cruise * (isHired ? CAB_PACE : 1), alarm: 0, waited: 0, passing: [], hasMetSomeone: false, segment: route.segmentAt(at), at, speed, called, stood, granted };
    Object.assign(vehicle, { isHired, trip, setOff, isPlaced: false, waited: 0, creepsTo: 0 });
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
