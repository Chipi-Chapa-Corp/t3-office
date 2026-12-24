import { canStopBefore, type Lead, type MovingPose } from "../../driving.ts";
import { inQuad, type Quad } from "../plan.ts";
import type { Route } from "./route.ts";
import type { Mover } from "./rules.ts";
import type { Crossing } from "./streets.ts";

const LOOK_AHEAD = 28;
const LOOK_STEP = 0.6;
const PERSON_LENGTH = 0.8;
const BODY_RADIUS = 0.9;
const SIDE_MARGIN = 0.2;
export const SHOULDERS = 0.26;
export const STEERS_ROUND = 0.35;
const KERB_REACH = 1.2;
const PATIENCE_SECONDS = 8;
const FORGIVEN_AFTER = 1.5;
const STOPS_SHORT = 0.6;
const BUMPER_GAP = 0.9;
const STRIPE_STEP = 0.2;
const STAYS_WITHIN = 0.5;

export interface Hazard {
  readonly x: number;
  readonly z: number;
  readonly radius: number;
  readonly isOnRoad: boolean;
  readonly speed: number;
  readonly yaw: number;
}

export interface Span {
  readonly crossing: number;
  readonly from: number;
  readonly to: number;
}

const grow = (quad: Quad, x: number, z: number): Quad => ({ x0: quad.x0 - x, x1: quad.x1 + x, z0: quad.z0 - z, z1: quad.z1 + z });

export function toHazards(poses: readonly MovingPose[], roads: readonly Quad[]): Hazard[] {
  return poses.flatMap(({ x, z, yaw, halfLength, speed }): Hazard[] => {
    if (!roads.some((road) => inQuad(road, x, z, KERB_REACH))) return [];
    const isOnRoad = roads.some((road) => inQuad(road, x, z));
    if (halfLength * 2 < PERSON_LENGTH) return [{ x, z, yaw, speed, radius: halfLength, isOnRoad }];
    const count = Math.ceil(halfLength / BODY_RADIUS);
    return Array.from({ length: count }, (_, i): Hazard => {
      const along = ((i + 0.5) / count - 0.5) * 2 * (halfLength - BODY_RADIUS / 2);
      return { x: x + Math.sin(yaw) * along, z: z + Math.cos(yaw) * along, yaw, speed, radius: BODY_RADIUS, isOnRoad };
    });
  });
}

export function findHazard({ route, at, build }: Mover, hazard: Hazard, isSqueezing = false): Lead | null {
  const { x, z } = route.path.pointAt(at);
  if ((hazard.x - x) ** 2 + (hazard.z - z) ** 2 > (LOOK_AHEAD + build.length) ** 2) return null;
  const nose = at + build.length / 2;
  const reach = build.halfWidth + (isSqueezing ? SHOULDERS - (build.hugsKerb ? STEERS_ROUND : 0) : hazard.radius + (hazard.isOnRoad ? SIDE_MARGIN : build.swing));
  for (let ahead = nose - build.halfWidth, apart = 0; ahead < nose + LOOK_AHEAD; ahead += Math.max(LOOK_STEP, apart - reach)) {
    const point = route.path.pointAt(ahead);
    apart = Math.hypot(hazard.x - point.x, hazard.z - point.z);
    if (apart > reach) continue;
    const further = (hazard.x - point.x) * Math.sin(point.yaw) + (hazard.z - point.z) * Math.cos(point.yaw);
    return { room: ahead + further - nose - hazard.radius, speed: Math.max(0, hazard.speed * Math.cos(hazard.yaw - point.yaw)) };
  }
  return null;
}

export function findHazards(mover: Mover, hazards: readonly Hazard[], asked: ReadonlySet<Hazard>): Lead[] {
  return hazards.flatMap((hazard) => findHazard(mover, hazard, asked.has(hazard) || (mover.build.hugsKerb && !hazard.isOnRoad)) ?? []);
}

export class Askings {
  #spots: readonly Hazard[] = [];

  add(idlers: readonly Hazard[]): void {
    this.#spots = [...this.#spots, ...idlers];
  }

  stillThere(hazards: readonly Hazard[]): ReadonlySet<Hazard> {
    const isNear = (one: Hazard, other: Hazard) => Math.hypot(one.x - other.x, one.z - other.z) < STAYS_WITHIN;
    this.#spots = this.#spots.filter((spot) => hazards.some((hazard) => isNear(spot, hazard)));
    return new Set(hazards.filter((hazard) => !hazard.isOnRoad && this.#spots.some((spot) => isNear(spot, hazard))));
  }
}

export function findSpans(route: Route, crossings: readonly Crossing[]): Span[] {
  const spans: Span[] = [];
  const open = new Map<number, number>();
  for (let at = 0; at < route.path.length; at += STRIPE_STEP) {
    const { x, z } = route.path.pointAt(at);
    crossings.forEach(({ stripes }, crossing) => {
      const isOn = inQuad(stripes, x, z);
      if (isOn && !open.has(crossing)) open.set(crossing, at);
      if (isOn || !open.has(crossing)) return;
      spans.push({ crossing, from: open.get(crossing)!, to: at });
      open.delete(crossing);
    });
  }
  return spans;
}

export class CrossingWatch {
  readonly #crossings: readonly { readonly stripes: Quad; readonly kerbs: Quad }[];
  readonly #waited: number[];
  readonly #clear: number[];
  readonly #wanted: boolean[];

  constructor(crossings: readonly Crossing[]) {
    this.#crossings = crossings.map(({ stripes, walk }) => ({ stripes, kerbs: walk === "x" ? grow(stripes, KERB_REACH, 0.2) : grow(stripes, 0.2, KERB_REACH) }));
    this.#waited = crossings.map(() => 0);
    this.#clear = crossings.map(() => 0);
    this.#wanted = crossings.map(() => false);
  }

  get isBusy(): boolean {
    return this.#wanted.includes(true);
  }

  update(people: readonly { readonly x: number; readonly z: number }[], dt: number): void {
    this.#crossings.forEach(({ stripes, kerbs }, i) => {
      const isWalked = people.some(({ x, z }) => inQuad(stripes, x, z));
      const isWaited = people.some(({ x, z }) => inQuad(kerbs, x, z));
      this.#clear[i] = isWaited ? 0 : this.#clear[i]! + dt;
      if (isWalked || this.#clear[i]! > FORGIVEN_AFTER) this.#waited[i] = 0;
      else if (isWaited) this.#waited[i]! += dt;
      this.#wanted[i] = isWalked || (isWaited && this.#waited[i]! < PATIENCE_SECONDS);
    });
  }

  findStops({ at, build, speed }: Mover, spans: readonly Span[]): Lead[] {
    const nose = at + build.length / 2;
    return spans.flatMap(({ crossing, from }): Lead[] => {
      const room = from - nose - STOPS_SHORT;
      const isDue = this.#wanted[crossing]! && room > -STOPS_SHORT && room < LOOK_AHEAD && canStopBefore(speed, room + STOPS_SHORT);
      return isDue ? [{ room: Math.max(0, room) + BUMPER_GAP, speed: 0 }] : [];
    });
  }
}
