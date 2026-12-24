import { seeded } from "../random.ts";
import { type CarName, CARS, FLEET, kindOf, TRAM, TRAM_COUPLING, TRAM_SECTION, TRAM_SPEED, TWO_WHEELERS, type TwoWheelerName } from "../vehicles/catalog.ts";
import { type Journey, Route, type RoutePlan, type Stay } from "./route.ts";
import type { Build } from "./rules.ts";
import { BICYCLE_HANDLING, CAR_HANDLING, crosses, type Halt, laneYaw, type Streets, TRAM_HANDLING } from "./streets.ts";
import { type Departure, PERIOD } from "./timetable.ts";

const SWING = 0.2;
const HEADWAY = 18;
const TRAMS = 3;
const HALT_SECONDS = 10;
const CLEARANCE = 6.5;
const TRAM_CLEARANCE = 10;
const RESERVE = 1.15;
const RESERVE_SECONDS = 90;
const LONGEST_ERRAND = 90;
const TWINS_APART = 14;
const NEW_CAR = 2;
const NEVER = 1000;
const STRAIGHT_SHARE = 0.62;
const BAKER = "car_baker";
const PRIVATE_CARS = CARS.filter((name) => name !== BAKER);
const OUT_FOR_A_RIDE = Object.keys(TWO_WHEELERS) as TwoWheelerName[];

export type VehicleName = CarName | typeof TRAM | TwoWheelerName;

export interface Vehicle {
  readonly name: VehicleName;
  readonly build: Build;
}

export interface Service extends Departure {
  readonly vehicle: number;
  readonly until: number;
}

export interface Roster {
  readonly vehicles: readonly Vehicle[];
  readonly services: readonly Service[];
}

export interface PackedRoster {
  readonly vehicles: readonly Vehicle[];
  readonly routes: readonly RoutePlan[];
  readonly services: readonly (Pick<Service, "vehicle" | "at" | "until"> & { readonly route: number })[];
}

export function packRoster({ vehicles, services }: Roster): PackedRoster {
  const routes = [...new Set(services.map(({ route }) => route))];
  return {
    vehicles,
    routes: routes.map(({ plan }) => plan),
    services: services.map(({ vehicle, at, until, route }) => ({ vehicle, at, until, route: routes.indexOf(route) })),
  };
}

export function openRoster({ vehicles, routes, services }: PackedRoster): Roster {
  const opened = routes.map((plan) => new Route(plan));
  return { vehicles, services: services.map((service) => ({ ...service, route: opened[service.route]!, build: vehicles[service.vehicle]!.build })) };
}

function buildOf(name: VehicleName): Build {
  if (name === TRAM) return { length: (TRAM_SECTION.length + TRAM_COUPLING) * 2, halfWidth: TRAM_SECTION.halfWidth, swing: 0, cruise: TRAM_SPEED, hugsKerb: false };
  const { length, halfWidth, speed } = kindOf(name);
  const hugsKerb = name in TWO_WHEELERS && TWO_WHEELERS[name as TwoWheelerName].pedals !== null;
  return { length, halfWidth, swing: hugsKerb ? 0 : SWING, cruise: speed, hugsKerb };
}

const wrap = (time: number) => ((time % PERIOD) + PERIOD) % PERIOD;
const apart = (a: number, b: number) => Math.min(wrap(a - b), wrap(b - a));

class Dispatcher {
  readonly vehicles: Vehicle[] = [];
  readonly services: Service[] = [];
  readonly #streets: Streets;
  readonly #routes = new Map<string, Route>();

  constructor(streets: Streets) {
    this.#streets = streets;
  }

  send(name: VehicleName, at: number, lanes: readonly number[], stays: readonly Stay[] = []): void {
    const build = buildOf(name);
    const route = this.#routeFor({ lanes, corners: null, skip: 0, stays, handling: name === TRAM ? TRAM_HANDLING : build.hugsKerb ? BICYCLE_HANDLING : CAR_HANDLING });
    const until = at + (route.path.length / build.cruise) * RESERVE + RESERVE_SECONDS + stays.reduce((sum, { hold }) => sum + hold, 0);
    const isFree = (vehicle: number) => this.services.every((other) => other.vehicle !== vehicle || (wrap(at - other.at) >= other.until - other.at && wrap(other.at - at) >= until - at));
    const free = this.vehicles.findIndex((vehicle, i) => vehicle.name === name && isFree(i));
    const vehicle = free >= 0 ? free : this.vehicles.push({ name, build }) - 1;
    this.services.push({ vehicle, route, build, at, until });
  }

  isBusy(lane: number, at: number): boolean {
    return this.services.some((other) => other.route.segments[0]!.id === `${lane}/0` && apart(other.at, at) < (other.build.halfWidth > 1 ? TRAM_CLEARANCE : CLEARANCE));
  }

  pickCar(at: number, rnd: () => number): CarName {
    const nearby = new Set(this.services.flatMap((other) => (apart(other.at, at) < TWINS_APART ? [this.vehicles[other.vehicle]!.name] : [])));
    const outings = (name: CarName) => this.services.filter(({ vehicle }) => this.vehicles[vehicle]!.name === name).length;
    const isIdle = (name: CarName) => this.vehicles.some((vehicle, i) => vehicle.name === name && this.services.every((other) => other.vehicle !== i || (wrap(at - other.at) >= other.until - other.at && wrap(other.at - at) >= LONGEST_ERRAND)));
    const costs = new Map(PRIVATE_CARS.map((name) => [name, (nearby.has(name) ? NEVER : 0) + outings(name) + (isIdle(name) ? 0 : NEW_CAR) + rnd()]));
    return PRIVATE_CARS.toSorted((a, b) => costs.get(a)! - costs.get(b)!)[0]!;
  }

  #routeFor(journey: Journey): Route {
    const key = JSON.stringify(journey);
    const route = this.#routes.get(key) ?? new Route(Route.plan(this.#streets, journey));
    this.#routes.set(key, route);
    return route;
  }
}

function wander({ plan }: Streets, entry: number, rnd: () => number): number[] {
  const lanes = [entry];
  let from = 0;
  for (;;) {
    const lane = plan.lanes[lanes.at(-1)!]!;
    const junction = plan.junctions
      .filter((quad) => crosses(lane, quad))
      .map((quad) => ({ quad, along: ((lane.axis === "x" ? quad.x0 + quad.x1 : quad.z0 + quad.z1) / 2 - lane.from) * lane.direction }))
      .filter(({ along }) => along > from + 1)
      .sort((a, b) => a.along - b.along)[0];
    if (!junction) return lanes;
    from = junction.along;
    if (rnd() < STRAIGHT_SHARE) continue;
    const side = rnd() < 0.5 ? 1 : -1;
    const next = plan.lanes.findIndex((other) => crosses(other, junction.quad) && Math.sin(laneYaw(other) - laneYaw(lane)) * side > 0.5);
    from = ((lane.axis === "x" ? junction.quad.z0 + junction.quad.z1 : junction.quad.x0 + junction.quad.x1) / 2 - plan.lanes[next]!.from) * plan.lanes[next]!.direction;
    lanes.push(next);
  }
}

export function planServices(streets: Streets): Roster {
  const rnd = seeded(515);
  const { bays, halts, lanes } = streets.plan;
  const dispatcher = new Dispatcher(streets);
  const stop = (halt: Halt): Stay => ({ lane: halt.lane, along: halt.at, hold: HALT_SECONDS });

  for (const [i, line] of new Set(halts.map(({ lane }) => lane)).entries()) {
    const stays = halts.filter(({ lane }) => lane === line).map(stop);
    for (let k = 0; k < TRAMS; k += 1) dispatcher.send(TRAM, ((k + i * 0.5) * PERIOD) / TRAMS + 4, [line], stays);
  }
  dispatcher.send(BAKER, 20, [bays.market.lane], [{ bay: "market", spot: 0, halfWidth: FLEET[BAKER].halfWidth, hold: 75 }]);
  for (const [name, at, spot, hold] of [["car_bambino", 30, 1, 85], ["car_cooper", 72, 0, 85], ["car_escargot", 172, 1, 60]] as const) {
    dispatcher.send(name, at, [bays.park.lane], [{ bay: "park", spot, halfWidth: FLEET[name].halfWidth, hold }]);
  }
  const quiet = lanes.flatMap((_, i) => (i === bays.market.lane ? [] : [i]));
  for (let k = 0; k < 12; k += 1) {
    const round = Math.floor(k / OUT_FOR_A_RIDE.length);
    const name = OUT_FOR_A_RIDE[k % OUT_FOR_A_RIDE.length]!;
    const lane = quiet[(k + round * 2) % quiet.length]!;
    let at = ((k + rnd() * 0.4) * PERIOD) / 12;
    while (dispatcher.isBusy(lane, at)) at += 1;
    dispatcher.send(name, wrap(at), [lane]);
  }

  lanes.forEach((_, entry) => {
    for (let at = rnd() * HEADWAY; at < PERIOD - CLEARANCE; at += HEADWAY * (0.75 + rnd() * 0.5)) {
      if (!dispatcher.isBusy(entry, at)) dispatcher.send(dispatcher.pickCar(at, rnd), at, wander(streets, entry, rnd));
    }
  });
  return dispatcher;
}
