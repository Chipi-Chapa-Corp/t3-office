import { type Collider, WORLD_SCALE } from "@t3-office/protocol";
import { ACCELERATION, type Lead } from "../../driving.ts";
import { type Box, inBox } from "../plan.ts";
import type { Path } from "./path.ts";
import type { Route } from "./route.ts";
import { type Mover, oncomingAt } from "./rules.ts";
import { LANE_WIDTH } from "./streets.ts";

const LOOK_STEP = 0.5;
const NOTICED_WITHIN = 3;
const LOOK_AHEAD = 32;
const MARGIN = 0.3;
const KERB_ROOM = 0.05;
const FURTHEST_LEFT = LANE_WIDTH + 0.2;
const SHIFTS_WITHIN = 8;
const SHIFTED_BEFORE = 1;
const WAITS_BEFORE = 4.5;
const ONCOMING_MARGIN = 14;
const LOOK_EVERY = 0.5;
const STANDING = 0.5;

interface Obstacle {
  readonly x: number;
  readonly z: number;
  readonly radius: number;
}

interface Spot {
  readonly along: number;
  readonly aside: number;
  readonly radius: number;
}

export interface Detour {
  readonly aside: number;
  readonly room: number;
  readonly share: number;
}

function toObstacles({ x, y, halfW, halfH, round, cos, sin }: Collider): Obstacle[] {
  const isWide = halfW > halfH;
  const [half, radius] = [(Math.max(halfW, halfH) + round) * WORLD_SCALE, (Math.min(halfW, halfH) + round) * WORLD_SCALE];
  const count = Math.max(1, Math.ceil(half / Math.max(radius, MARGIN)));
  return Array.from({ length: count }, (_, i) => {
    const along = count === 1 ? 0 : ((i / (count - 1)) * 2 - 1) * (half - radius);
    return { x: x * WORLD_SCALE + (isWide ? cos : -sin) * along, z: y * WORLD_SCALE + (isWide ? sin : cos) * along, radius };
  });
}

const isSame = (some: readonly Obstacle[], others: readonly Obstacle[]): boolean => some.length === others.length && some.every(({ x, z }, i) => x === others[i]!.x && z === others[i]!.z);

function findSpots(path: Path, obstacles: readonly Obstacle[]): Spot[] {
  const nearest = obstacles.map(() => ({ distance: NOTICED_WITHIN, along: 0, aside: 0 }));
  for (let at = 0; at < path.length; at += LOOK_STEP) {
    const { x, z, yaw } = path.pointAt(at);
    obstacles.forEach((obstacle, i) => {
      const [dx, dz] = [obstacle.x - x, obstacle.z - z];
      const distance = Math.hypot(dx, dz);
      if (distance < nearest[i]!.distance) nearest[i] = { distance, along: at, aside: dx * Math.cos(yaw) - dz * Math.sin(yaw) };
    });
  }
  return nearest.flatMap(({ distance, along, aside }, i) => (distance < NOTICED_WITHIN ? [{ along, aside, radius: obstacles[i]!.radius }] : [])).sort((a, b) => a.along - b.along);
}

export class Detours {
  readonly #roads: readonly Box[];
  #things: readonly Collider[] = [];
  #parked: readonly Collider[] = [];
  #obstacles: readonly Obstacle[] = [];
  readonly #spots = new Map<Route, readonly Spot[]>();

  constructor(roads: readonly Box[]) {
    this.#roads = roads;
  }

  look(things: readonly Collider[], parked: readonly Collider[]): void {
    if (things === this.#things && parked === this.#parked) return;
    [this.#things, this.#parked] = [things, parked];
    const obstacles = [...things, ...parked].flatMap(toObstacles).filter(({ x, z, radius }) => this.#roads.some((road) => inBox(road, x, z, radius)));
    if (isSame(obstacles, this.#obstacles)) return;
    this.#obstacles = obstacles;
    this.#spots.clear();
  }

  find({ route, at, build }: Mover): Detour | null {
    if (this.#obstacles.length === 0) return null;
    const [nose, tail] = [at + build.length / 2, at - build.length / 2];
    const reach = build.halfWidth + MARGIN;
    const inTheWay = this.#spotsOn(route).filter(({ along, aside, radius }) => along + radius > tail - SHIFTS_WITHIN && along - radius < nose + LOOK_AHEAD && Math.abs(aside) < reach + radius);
    const first = inTheWay[0];
    if (!first) return null;
    const group = inTheWay.filter(({ along }) => along - first.along < build.length + SHIFTS_WITHIN);
    const right = Math.min(...group.map(({ aside, radius }) => aside - radius)) - reach;
    const left = Math.max(...group.map(({ aside, radius }) => aside + radius)) + reach;
    const before = Math.min(...group.map(({ along, radius }) => along - radius)) - nose;
    const after = tail - Math.max(...group.map(({ along, radius }) => along + radius));
    return {
      aside: !build.hugsKerb && right > build.halfWidth + KERB_ROOM - LANE_WIDTH / 2 ? right : left,
      room: before,
      share: Math.max(0, Math.min(1, (SHIFTS_WITHIN + SHIFTED_BEFORE - Math.max(before, after)) / SHIFTS_WITHIN)),
    };
  }

  #spotsOn(route: Route): readonly Spot[] {
    const spots = this.#spots.get(route) ?? findSpots(route.path, this.#obstacles);
    this.#spots.set(route, spots);
    return spots;
  }
}

export function mustWait({ aside, room }: Detour, me: Mover, others: readonly Mover[]): boolean {
  if (aside > FURTHEST_LEFT) return true;
  if (aside < LANE_WIDTH / 2 - me.build.halfWidth) return false;
  const here = me.route.path.pointAt(me.at);
  const stretch = Math.max(0, room) + me.build.length + ONCOMING_MARGIN;
  const seconds = stretch / me.build.cruise + (me.build.cruise - me.speed) / ACCELERATION;
  const moments = Array.from({ length: Math.ceil(seconds / LOOK_EVERY) + 1 }, (_, i) => i * LOOK_EVERY);
  return others.some((other) => {
    const reachIn = (time: number) => Math.min(other.build.cruise * time, other.speed * time + (ACCELERATION * time * time) / 2);
    const spot = other.route.path.pointAt(other.at);
    if (Math.hypot(spot.x - here.x, spot.z - here.z) > stretch + other.build.length / 2 + reachIn(seconds + LOOK_EVERY) + LANE_WIDTH * 2) return false;
    return moments.some((later) => {
      const ahead = oncomingAt(here, other.route.path.pointAt(other.at + reachIn(later)));
      return ahead !== null && ahead > -other.build.length && ahead < stretch + other.build.length / 2;
    });
  });
}

export function strays({ aside, isPassing, mover }: { readonly aside: number; readonly isPassing: boolean; readonly mover: Mover }): boolean {
  return isPassing && mover.speed < STANDING && aside > LANE_WIDTH / 2 - mover.build.halfWidth;
}

export function findStrays(me: Mover, others: readonly Mover[]): Lead[] {
  if (me.build.hugsKerb) return [];
  const here = me.route.path.pointAt(me.at);
  return others.flatMap((other) => {
    const ahead = oncomingAt(here, other.route.path.pointAt(other.at)) ?? 0;
    const room = ahead - (me.build.length + other.build.length) / 2;
    return room > 0 && room < LOOK_AHEAD ? [{ room, speed: 0 }] : [];
  });
}

export const roomToWait = ({ room }: Detour): number => room - WAITS_BEFORE;
