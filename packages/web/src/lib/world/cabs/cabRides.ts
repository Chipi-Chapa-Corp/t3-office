import { CAB_SEAT, type CabOrder } from "@t3-office/protocol";
import * as THREE from "three";
import { turnBetween } from "../../gait3d.ts";
import type { ThingHint } from "../../things/thingHands.ts";
import type { CityPlan } from "../cityPlan.ts";
import type { Carrier, TownSeat } from "../seats.ts";
import type { Driven, LiveStreets } from "../streets/liveStreets.ts";
import { Route } from "../streets/route.ts";
import type { Mover } from "../streets/rules.ts";
import { alongLane, spotOnLane } from "../streets/streets.ts";
import { isDeadEnd, journeyOf, type LanePlace, planEntry, planRide, restingPlacesNear, type Ride, takeOver } from "../streets/wayfinding.ts";
import type { Spot } from "../townPlan.ts";
import { FLEET } from "../vehicles/catalog.ts";
import type { Vehicle } from "../vehicles/roofWalk.ts";
import { CAB_PLACES, SHEET_HANGS } from "./cabPlaces.ts";
import { type Chart, chartOf, isInside, type Landmark, landmarkAt, landmarksOf, offChart } from "./landmarks.ts";

const CAB = "car_taxi";
const TICKET = new RegExp(`^${CAB_SEAT}(\\d+)-(\\d)$`);
const STANDS_BELOW = 0.1;
const STEPS_OUT = 0.6;
const BOARDS_WITHIN = 1.8;
const WALKS_LIKE = 8;
const STOPS_AT_ONES_FEET = 60;
const ENTRY_COSTS = 40;
const COMES_WITHIN = 7;
const HAILS_FROM = 5;
const NOT_WORTH_IT = 10;
const IS_HERE_WITHIN = 14;
const FAR_ENOUGH = 40;
const KERB = { from: 1.2, to: 2.9 } as const;
const HOLDS = { hailed: 30, boarded: 7, arrived: 14 } as const;
const COMING: ThingHint = { at: [0, 0, 0], keys: [], note: "Your cab is coming" };
const SAYS_ABOVE = 2.1;
const LOOKS_AGAIN_AFTER = 20;
const SAME_GOAL = 1;

export interface Cab {
  readonly driven: Driven;
  readonly ride: Vehicle;
}

interface Running {
  readonly vehicle: number;
  readonly driven: Driven;
  readonly ride: Vehicle;
  readonly mover: Mover;
}

export interface Errand {
  readonly name: string | null;
  readonly place: number;
  readonly spot: Spot;
  readonly pin: Spot;
  readonly take: (() => void) | null;
  readonly isHere: boolean;
}

interface Search {
  readonly vehicle: number;
  readonly goal: Spot;
  readonly ride: Ride | null;
  looks: number;
}

const local = new THREE.Matrix4();
const ray = new THREE.Ray();
const met = new THREE.Vector3();
const face = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
const turn = new THREE.Euler(0, 0, 0, "YXZ");

export const bodyOf = ({ x, y, z, yaw, pitch, roll }: Vehicle, into: THREE.Matrix4): THREE.Matrix4 => into.makeRotationFromEuler(turn.set(pitch, yaw, roll)).setPosition(x, y, z);

const readTicket = (id: string) => {
  const [vehicle, place] = TICKET.exec(id)?.slice(1).map(Number) ?? [];
  return CAB_PLACES[place!] ? { vehicle: vehicle!, place: CAB_PLACES[place!]!, index: place! } : null;
};

export class CabRides implements Carrier {
  readonly chart: Chart;
  readonly landmarks: readonly Landmark[];
  readonly #cabs: ReadonlyMap<number, Cab>;
  readonly #streets: LiveStreets;
  readonly #plan: CityPlan;
  #seated: readonly string[] = [];
  #own: string | null = null;
  #yaw = 0;
  #kerb: Spot;
  #hailed: number | null = null;
  #pointed: Errand | null = null;
  #orders: CabOrder[] = [];
  #search: Search | null = null;

  constructor(vehicles: readonly Cab[], streets: LiveStreets, plan: CityPlan) {
    this.#cabs = new Map([...vehicles.entries()].filter(([, { driven }]) => driven.name === CAB));
    this.#streets = streets;
    this.#plan = plan;
    this.chart = chartOf(plan);
    this.landmarks = landmarksOf(plan, this.chart);
    this.#kerb = this.landmarks[0]!.at;
  }

  takeOrders(): readonly CabOrder[] {
    const orders = this.#orders;
    this.#orders = [];
    return orders;
  }

  get pointed(): Errand | null {
    return this.#pointed;
  }

  isAtKerb(at: Spot): boolean {
    return this.#streets.streets.plan.lanes.some((lane) => {
      const along = alongLane(lane, { x: at[0], z: at[1] });
      const { x, z } = spotOnLane(lane, along, 0);
      const away = Math.hypot(x - at[0], z - at[1]);
      return away > KERB.from && away < KERB.to;
    });
  }

  headingOf(own: string): number {
    return this.#cabOf(own)?.ride.yaw ?? 0;
  }

  hiredNear({ x, z }: { readonly x: number; readonly z: number }, reach: number): { readonly ride: Vehicle; readonly goal: Spot | null; readonly pointed: Errand | null } | null {
    const away = ({ ride }: Running) => Math.hypot(ride.x - x, ride.z - z);
    const [cab] = this.#running().filter((each) => each.driven.isHired && away(each) < reach).toSorted((a, b) => away(a) - away(b));
    if (!cab) return null;
    const isOwn = this.#own !== null && readTicket(this.#own)?.vehicle === cab.vehicle;
    return { ride: cab.ride, goal: this.#pin(this.#goalOf(cab)), pointed: isOwn ? this.#pointed : null };
  }

  step(own: string | null, seated: readonly string[], sight: THREE.Ray | null): number {
    this.#seated = seated;
    const cab = own === null ? null : this.#cabOf(own);
    const hasJustSatDown = own !== this.#own;
    this.#own = own;
    this.#pointed = cab && sight ? this.#readChart(cab, readTicket(own!)!.index, sight) : null;
    if (!cab) return 0;
    const turned = hasJustSatDown ? 0 : turnBetween(this.#yaw, cab.ride.yaw);
    this.#yaw = cab.ride.yaw;
    this.#kerb = this.#besideDoor(cab.ride);
    if (hasJustSatDown) {
      this.#hailed = null;
      this.#setOff(cab);
    }
    return turned;
  }

  hail(at: Spot): (() => void) | null {
    if (this.noticeNear(at)) return null;
    const { streets, driven } = this.#streets;
    const free = this.#running().filter((cab) => this.#isFree(cab));
    const movers = driven.flatMap(({ mover }) => mover ?? []);
    const idle = [...this.#cabs].find(([, cab]) => !cab.driven.mover);
    const offers = restingPlacesNear(streets, at, FLEET[CAB].length).filter((kerb) => kerb.walk < COMES_WITHIN && !isDeadEnd(streets, kerb)).flatMap((kerb) => {
      const cost = kerb.walk * STOPS_AT_ONES_FEET;
      const passing = free.flatMap((cab) => {
        const ride = planRide(streets, cab.mover, [kerb], 0);
        return ride && ride.length > HAILS_FROM ? [{ vehicle: cab.vehicle, mover: cab.mover, ride, cost: cost + ride.length }] : [];
      });
      const entry = idle && planEntry(streets, movers, kerb);
      return entry ? [...passing, { vehicle: idle[0], mover: null, ride: entry, cost: cost + entry.length + ENTRY_COSTS }] : passing;
    });
    const [best] = offers.toSorted((a, b) => a.cost - b.cost);
    if (!best) return null;
    const { vehicle, ride: { lane, along, start } } = best;
    return () => {
      this.#hailed = vehicle;
      this.#orders.push(this.#order(best, start, [{ lane, along, hold: HOLDS.hailed }]));
    };
  }

  stopHere(own: string): void {
    const cab = this.#cabOf(own);
    if (!cab) return;
    const { x, z } = cab.mover.route.path.pointAt(cab.mover.at + cab.mover.speed);
    const ride = planRide(this.#streets.streets, cab.mover, restingPlacesNear(this.#streets.streets, [x, z], FLEET[CAB].length), WALKS_LIKE);
    if (ride) this.#orders.push(this.#order(cab, ride.start, [this.#arriveAt(ride)]));
  }

  isAboard(id: string): boolean {
    return readTicket(id) !== null;
  }

  noticeNear(at: Spot): ThingHint | null {
    const hire = this.#hailed === null ? null : this.#streets.hireOf(this.#hailed);
    if (!hire || !this.#isAwaited(this.#hailed!)) return null;
    const [x, z] = this.#spotOf(hire.job.stays[0]!);
    return Math.hypot(x - at[0], z - at[1]) < COMES_WITHIN ? { ...COMING, at: [at[0], SAYS_ABOVE, at[1]] } : null;
  }

  seatAt(id: string): TownSeat | null {
    const cab = this.#cabOf(id);
    return cab && this.#seat(cab, readTicket(id)!.index);
  }

  seatNear(at: Spot, isTaken: (id: string) => boolean): TownSeat | null {
    for (const cab of this.#running()) {
      if (cab.mover.speed > STANDS_BELOW || Math.hypot(cab.ride.x - at[0], cab.ride.z - at[1]) > FLEET[CAB].length) continue;
      const isAtDoor = [-1, 1].some((side) => {
        const [x, z] = this.#besideDoor(cab.ride, side);
        return Math.hypot(x - at[0], z - at[1]) < BOARDS_WITHIN;
      });
      const free = isAtDoor ? CAB_PLACES.findIndex((_, i) => !isTaken(ticketOf(cab, i))) : -1;
      if (free >= 0) return this.#seat(cab, free);
    }
    return null;
  }

  seatBeyond(id: string, heading: number, isTaken: (id: string) => boolean): TownSeat | null {
    const [ticket, cab] = [readTicket(id)!, this.#cabOf(id)];
    if (!cab) return null;
    const [from, to] = [this.#seat(cab, ticket.index), this.#seat(cab, 1 - ticket.index)];
    const isThatWay = (to.x - from.x) * Math.sin(heading) + (to.z - from.z) * Math.cos(heading) > Math.abs(ticket.place.side);
    return isThatWay && !isTaken(to.id) ? to : null;
  }

  doorstep(id: string): Spot | null {
    const cab = this.#cabOf(id);
    return cab && cab.mover.speed < STANDS_BELOW ? this.#besideDoor(cab.ride) : null;
  }

  lastStop(id: string): Spot {
    const cab = this.#cabOf(id);
    return cab ? this.#besideDoor(cab.ride) : this.#kerb;
  }

  isOver(id: string): boolean {
    if (!this.#streets.isOpen) return false;
    const cab = this.#cabOf(id);
    if (!cab) return true;
    return cab.driven.isHired && cab.mover.called === cab.mover.route.calls.length && cab.mover.speed > STANDS_BELOW && this.#streets.hireOf(cab.vehicle)!.job.stays.length > 0;
  }

  #readChart(cab: Running, place: number, sight: THREE.Ray): Errand | null {
    bodyOf(cab.ride, local).multiply(SHEET_HANGS[place]!);
    ray.copy(sight).applyMatrix4(local.invert());
    const { halfWidth, halfHeight } = this.chart;
    if (ray.direction.z >= 0 || !ray.intersectPlane(face, met) || Math.abs(met.x) > halfWidth || Math.abs(met.y) > halfHeight) return null;
    const pointed = offChart(this.chart, [met.x, met.y]);
    const landmark = landmarkAt(this.landmarks, pointed);
    if (!landmark && !isInside(this.#plan.walkable, pointed)) return null;
    const goal = landmark?.at ?? pointed;
    const ride = this.#lookUp(cab, goal);
    const spot = ride ? this.#spotOf(ride) : pointed;
    return { place, name: landmark?.name ?? null, spot, pin: this.#pin(spot), take: ride && (() => this.#driveTo(cab, goal)), isHere: Math.hypot(cab.ride.x - goal[0], cab.ride.z - goal[1]) < IS_HERE_WITHIN };
  }

  #lookUp(cab: Running, goal: Spot): Ride | null {
    const last = this.#search;
    const isKnown = last?.vehicle === cab.vehicle && last.looks < LOOKS_AGAIN_AFTER && Math.hypot(last.goal[0] - goal[0], last.goal[1] - goal[1]) < SAME_GOAL;
    const search = isKnown ? last : { vehicle: cab.vehicle, goal, ride: this.#rideTo(cab, goal), looks: 0 };
    search.looks += 1;
    this.#search = search;
    return search.ride;
  }

  #driveTo(cab: Running, goal: Spot): void {
    const ride = this.#rideTo(cab, goal);
    if (ride) this.#orders.push(this.#order(cab, ride.start, [this.#arriveAt(ride)]));
  }

  #pin<T extends Spot | null>(spot: T): T | Spot {
    if (!spot || isInside(this.#plan.walkable, spot)) return spot;
    const away = ({ at }: Landmark) => Math.hypot(at[0] - spot[0], at[1] - spot[1]);
    return this.landmarks.filter(({ isAway }) => isAway).toSorted((a, b) => away(a) - away(b))[0]?.on ?? spot;
  }

  #running(): Running[] {
    return [...this.#cabs].flatMap(([vehicle, { driven, ride }]) => (driven.mover && !ride.isAway ? [{ vehicle, driven, ride, mover: driven.mover }] : []));
  }

  #cabOf(id: string): Running | null {
    const ticket = readTicket(id);
    return (ticket && this.#running().find(({ vehicle }) => vehicle === ticket.vehicle)) ?? null;
  }

  #isAwaited(vehicle: number): boolean {
    const mover = this.#cabs.get(vehicle)!.driven.mover;
    return mover !== null && mover.called < mover.route.calls.length;
  }

  #isFree({ vehicle, driven }: Running): boolean {
    const isTaken = this.#seated.some((id) => readTicket(id)?.vehicle === vehicle);
    return !isTaken && !(driven.isHired && this.#isAwaited(vehicle));
  }

  #setOff(cab: Running): void {
    const isStanding = cab.mover.speed < STANDS_BELOW;
    const goal = this.#goalOf(cab);
    if (goal && !isStanding) return;
    const [x, z] = [cab.ride.x, cab.ride.z];
    const other = this.landmarks.find(({ at }) => Math.hypot(at[0] - x, at[1] - z) > FAR_ENOUGH)!;
    const ride = this.#rideTo(cab, goal ?? other.at);
    const here = this.#standingAt(cab);
    if (ride) this.#orders.push(this.#order(cab, ride.start, [...(here ? [{ ...here, hold: HOLDS.boarded }] : []), this.#arriveAt(ride)]));
  }

  #goalOf({ vehicle, mover }: Running): Spot | null {
    const stays = this.#streets.hireOf(vehicle)?.job.stays.slice(mover.called + (mover.stood > 0 ? 1 : 0)) ?? [];
    const goal = stays.at(-1);
    return goal ? this.#spotOf(goal) : null;
  }

  #spotOf({ lane, along }: LanePlace): Spot {
    const { x, z } = spotOnLane(this.#streets.streets.plan.lanes[lane]!, along, 0);
    return [x, z];
  }

  #arriveAt({ lane, along }: LanePlace): CabOrder["stays"][number] {
    return { lane, along, hold: HOLDS.arrived };
  }

  #rideTo(cab: Running, goal: Spot): Ride | null {
    const ride = planRide(this.#streets.streets, cab.mover, restingPlacesNear(this.#streets.streets, goal, FLEET[CAB].length), WALKS_LIKE);
    return ride && ride.length > NOT_WORTH_IT ? ride : null;
  }

  #standingAt({ vehicle, mover }: Running): LanePlace | null {
    const stay = mover.stood > 0 ? this.#streets.hireOf(vehicle)?.job.stays[mover.called] : undefined;
    return stay ? { lane: stay.lane, along: stay.along } : null;
  }

  #order({ vehicle, mover }: { readonly vehicle: number; readonly mover: Mover | null }, start: Ride["start"], stays: CabOrder["stays"]): CabOrder {
    const route = new Route(Route.plan(this.#streets.streets, journeyOf({ ...start, stays })));
    const { at, speed } = mover ? takeOver(mover, route, mover) : { at: 0, speed: this.#streets.driven[vehicle]!.build.cruise };
    return { town: this.#streets.town, vehicle, ...start, stays, at, speed };
  }

  #besideDoor({ x, z, yaw }: Vehicle, side = -1): Spot {
    const [out, ahead] = [side * (FLEET[CAB].halfWidth + STEPS_OUT), CAB_PLACES[0]!.ahead];
    return [x + Math.cos(yaw) * out + Math.sin(yaw) * ahead, z - Math.sin(yaw) * out + Math.cos(yaw) * ahead];
  }

  #seat(cab: Running, index: number): TownSeat {
    const { side, ahead, height, posture } = CAB_PLACES[index]!;
    const { x, y, z, yaw, moved } = cab.ride;
    const [sin, cos] = [Math.sin(yaw), Math.cos(yaw)];
    return { id: ticketOf(cab, index), x: x + sin * ahead + cos * side, z: z + cos * ahead - sin * side, yaw, floor: y, height, posture, moved, rose: 0 };
  }
}

const ticketOf = ({ vehicle }: Pick<Running, "vehicle">, index: number): string => `${CAB_SEAT}${vehicle}-${index}`;
