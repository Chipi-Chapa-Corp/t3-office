import { canStopBefore, type Lead, type MovingPose } from "../../driving.ts";
import { type Box, inBox } from "../plan.ts";
import type { Route } from "./route.ts";
import type { Mover } from "./rules.ts";

const LOOK_AHEAD = 28;
const UNHURRIED_BRAKING = 2;
const LOOK_STEP = 0.6;
const PERSON_LENGTH = 0.8;
const BODY_RADIUS = 0.9;
const SIDE_MARGIN = 0.2;
const KERB_REACH = 1.2;
const BESIDE_STRIPES = 0.2;
const PATIENCE_SECONDS = 8;
const FORGIVEN_AFTER = 1.5;
const STOPS_SHORT = 0.6;
const BUMPER_GAP = 0.9;
const STRIPE_STEP = 0.2;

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

export function toHazards(poses: readonly MovingPose[], roads: readonly Box[]): Hazard[] {
  return poses.flatMap(({ x, z, yaw, halfLength, speed }): Hazard[] => {
    if (!roads.some((road) => inBox(road, x, z, KERB_REACH))) return [];
    const isOnRoad = roads.some((road) => inBox(road, x, z));
    if (halfLength * 2 < PERSON_LENGTH) return [{ x, z, yaw, speed, radius: halfLength, isOnRoad }];
    const count = Math.ceil(halfLength / BODY_RADIUS);
    return Array.from({ length: count }, (_, i): Hazard => {
      const along = ((i + 0.5) / count - 0.5) * 2 * (halfLength - BODY_RADIUS / 2);
      return { x: x + Math.sin(yaw) * along, z: z + Math.cos(yaw) * along, yaw, speed, radius: BODY_RADIUS, isOnRoad };
    });
  });
}

function seesAhead(speed: number): number {
  return Math.max(LOOK_AHEAD, (speed * speed) / (2 * UNHURRIED_BRAKING));
}

export function findHazards({ route, at, build, speed }: Mover, hazards: readonly Hazard[]): Lead[] {
  const { x, z } = route.path.pointAt(at);
  const nose = at + build.length / 2;
  const furthest = seesAhead(speed);
  const seen = (furthest + build.length) ** 2;
  return hazards.filter((hazard) => (hazard.x - x) ** 2 + (hazard.z - z) ** 2 < seen).flatMap((hazard): Lead[] => {
    const reach = build.halfWidth + hazard.radius + (hazard.isOnRoad ? SIDE_MARGIN : build.swing);
    for (let ahead = nose - build.halfWidth, apart = 0; ahead < nose + furthest; ahead += Math.max(LOOK_STEP, apart - reach)) {
      const point = route.path.pointAt(ahead);
      apart = Math.hypot(hazard.x - point.x, hazard.z - point.z);
      if (apart > reach) continue;
      const further = (hazard.x - point.x) * Math.sin(point.yaw) + (hazard.z - point.z) * Math.cos(point.yaw);
      return [{ room: ahead + further - nose - hazard.radius, speed: Math.max(0, hazard.speed * Math.cos(hazard.yaw - point.yaw)) }];
    }
    return [];
  });
}

export function findSpans({ path }: Route, crossings: readonly Box[]): Span[] {
  return crossings.flatMap((stripes, crossing) => {
    const spans: Span[] = [];
    const reach = Math.hypot(stripes.halfW, stripes.halfD);
    let from: number | null = null;
    for (let step = 0; step * STRIPE_STEP < path.length; ) {
      const at = step * STRIPE_STEP;
      const { x, z } = path.pointAt(at);
      if (inBox(stripes, x, z)) {
        from ??= at;
        step += 1;
        continue;
      }
      if (from !== null) spans.push({ crossing, from, to: at });
      from = null;
      step += Math.max(1, Math.floor((Math.hypot(stripes.x - x, stripes.z - z) - reach) / STRIPE_STEP));
    }
    return spans;
  });
}

export class CrossingWatch {
  readonly #crossings: readonly Box[];
  readonly #waited: number[];
  readonly #clear: number[];
  readonly #wanted: boolean[];

  constructor(crossings: readonly Box[]) {
    this.#crossings = crossings;
    this.#waited = crossings.map(() => 0);
    this.#clear = crossings.map(() => 0);
    this.#wanted = crossings.map(() => false);
  }

  get isBusy(): boolean {
    return this.#wanted.includes(true);
  }

  update(people: readonly { readonly x: number; readonly z: number }[], dt: number): void {
    this.#crossings.forEach((stripes, i) => {
      const isWalked = people.some(({ x, z }) => inBox(stripes, x, z));
      const isWaited = people.some(({ x, z }) => inBox(stripes, x, z, KERB_REACH, BESIDE_STRIPES));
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
      const isDue = this.#wanted[crossing]! && room > -STOPS_SHORT && room < seesAhead(speed) && canStopBefore(speed, room + STOPS_SHORT);
      return isDue ? [{ room: Math.max(0, room) + BUMPER_GAP, speed: 0 }] : [];
    });
  }
}
