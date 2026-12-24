import type { LiveStreets } from "./streets/liveStreets.ts";
import { spotOnLane, type StreetPlan } from "./streets/streets.ts";
import { ROAD_Y, WALK_Y } from "./levels.ts";
import type { Placement } from "./plan.ts";
import { CRATE } from "./vehicles/catalog.ts";
import type { MovingRide } from "./vehicles/fleet.ts";

const PACE = 1.25;
const HANDLING_SECONDS = 1.3;
const STARTS_AFTER = 1.5;
const TAKEN_EVERY = 16;
const CRATES = 6;
const CRATE_HEIGHT = 0.21;
const TRAIL = [[0, -1.9], [-2.8, -1.9], [-2.9, -3.7], [-0.6, -3.95]] as const;
const STACK = [[0, -4.1], [0.56, -4.1]] as const;

interface Spot {
  readonly x: number;
  readonly z: number;
}

export class Delivery {
  readonly crates: readonly Placement[];
  readonly #trail: readonly Spot[];
  readonly #lengths: readonly number[];
  readonly #length: number;
  readonly #trip: number;

  constructor({ lanes, bays }: StreetPlan) {
    const lane = lanes[bays.market.lane]!;
    const place = ([ahead, aside]: readonly [number, number]) => spotOnLane(lane, bays.market.spots[0]! + ahead, aside);
    this.#trail = TRAIL.map(place);
    this.#lengths = this.#trail.slice(1).map(({ x, z }, i) => Math.hypot(x - this.#trail[i]!.x, z - this.#trail[i]!.z));
    this.#length = this.#lengths.reduce((sum, length) => sum + length, 0);
    this.#trip = (this.#length / PACE + HANDLING_SECONDS) * 2;
    this.crates = Array.from({ length: CRATES }, (_, i) => ({ asset: CRATE, ...place(STACK[i % 2]!), y: WALK_Y + 0.01 + Math.floor(i / 2) * CRATE_HEIGHT, rotY: (i % 3) * 0.07 - 0.07, scale: 1, isShadowless: true }));
  }

  update(streets: LiveStreets, porter: MovingRide): number {
    const visit = streets.visit("market");
    if (!visit) return 0;
    const working = visit.since - STARTS_AFTER;
    const trips = Math.min(CRATES, Math.floor(visit.hold / this.#trip));
    const isWorking = visit.isHere && working > 0 && working < trips * this.#trip;
    porter.isAway = !isWorking;
    if (isWorking) this.#walk(porter, working % this.#trip);
    const brought = Math.min(trips, Math.floor((Math.max(0, working) + this.#trip / 2) / this.#trip));
    return Math.max(0, brought - Math.max(0, Math.floor((visit.since - visit.hold) / TAKEN_EVERY)));
  }

  #walk(porter: MovingRide, time: number): void {
    const oneWay = this.#length / PACE;
    const isComing = time > oneWay + HANDLING_SECONDS;
    const walked = Math.min(this.#length, (isComing ? time - oneWay - HANDLING_SECONDS : time) * PACE);
    let along = isComing ? this.#length - walked : walked;
    let leg = 0;
    while (leg < this.#lengths.length - 1 && along > this.#lengths[leg]!) along -= this.#lengths[leg++]!;
    const [from, to] = [this.#trail[leg]!, this.#trail[leg + 1]!];
    const share = along / this.#lengths[leg]!;
    const facing = isComing ? -1 : 1;
    porter.x = from.x + (to.x - from.x) * share;
    porter.z = from.z + (to.z - from.z) * share;
    porter.y = leg === 0 ? ROAD_Y : WALK_Y;
    porter.yaw = Math.atan2((to.x - from.x) * facing, (to.z - from.z) * facing);
    porter.travelled = walked;
    porter.doors = isComing ? 0 : 1;
  }
}
