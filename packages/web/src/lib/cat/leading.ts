import { smooth } from "../people/form.ts";
import { type Vec, mix } from "../world/sculptor.ts";
import type { Beast } from "./beast.ts";
import { type Track, stride } from "./gait.ts";
import { type Moment, trackThrough, turnedBy } from "./journey.ts";
import { blendPoses } from "./poses.ts";

export interface Route {
  readonly points: readonly Vec[];
  readonly waitsAt: number;
  readonly turn: number;
}

export interface Led extends Moment {
  readonly pitch: number;
}

const NOTICES = 2.4;
export const KEEPS = 1.9;
const TROTS = 1.6;
const PICKS_UP = 9;
const SLOWS = { from: 5, least: 0.25 } as const;
const STEP = 0.04;
const SLOPE = 0.12;
const SETTLES = 5;
const STRIDES_AT = 0.7;
const STILL_ON_THE_WAY = 0.5;

const apart = (a: Vec, b: Vec) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

export class Leading {
  readonly #beast: Beast;
  readonly #route: Route;
  readonly #track: Track;
  readonly #passed: readonly number[];
  readonly #waits: number;
  #way: number;
  #speed = 0;
  #effort = 0;

  constructor(beast: Beast, route: Route, from: Vec | null = null) {
    this.#beast = beast;
    this.#route = route;
    this.#track = trackThrough(route.points.map(([x, , z]) => [x, z]));
    this.#passed = route.points.reduce<number[]>((passed, [x, , z], i) => [...passed, i === 0 ? 0 : passed[i - 1]! + Math.hypot(x - route.points[i - 1]![0], z - route.points[i - 1]![2])], []);
    this.#waits = this.#passed[route.waitsAt]!;
    this.#way = this.#waits;
    if (!from) return;
    const ways = Array.from({ length: Math.ceil(this.#track.length / STEP) }, (_, i) => i * STEP);
    const nearest = ways.reduce((best, way) => (apart(this.#at(way), from) < apart(this.#at(best), from) ? way : best));
    if (apart(this.#at(nearest), from) < STILL_ON_THE_WAY) this.#way = nearest;
  }

  step(guests: readonly Vec[], dt: number): Led {
    const { length } = this.#track;
    const isSeen = this.#way >= this.#waits && guests.some((guest) => apart(guest, this.#at(this.#way)) < NOTICES);
    const goal = isSeen || this.#way > this.#waits ? length : this.#waits;
    const left = goal - this.#way;
    this.#speed = Math.min(this.#speed + PICKS_UP * dt, TROTS, left * SLOWS.from + SLOWS.least);
    const was = this.#way;
    this.#way = Math.min(goal, was + this.#speed * dt);
    while (this.#way < length && guests.some((guest) => apart(guest, this.#at(this.#way)) < KEEPS)) this.#way += STEP;
    this.#way = Math.min(length, this.#way);
    this.#effort = mix(Math.min(1, (this.#way - was) / dt / STRIDES_AT), this.#effort, Math.exp(-SETTLES * dt));
    return this.#moment();
  }

  #moment(): Led {
    const { sit } = this.#beast.poses;
    const [x, y, z] = this.#at(this.#way);
    const effort = smooth(0, 1, this.#effort);
    const heading = this.#track.at(this.#way).heading;
    const falls = this.#heightAt(this.#way - SLOPE) - this.#heightAt(this.#way + SLOPE);
    return {
      x, y, z,
      heading: this.#route.turn + turnedBy(this.#route.turn, heading) * effort,
      pitch: Math.atan2(falls, SLOPE * 2) * effort,
      pose: blendPoses(sit, stride(this.#beast, this.#track, this.#way, "trot", 1), effort),
    };
  }

  #at(way: number): Vec {
    const { x, z } = this.#track.at(way);
    return [x, this.#heightAt(way), z];
  }

  #heightAt(way: number): number {
    const { points } = this.#route;
    const leg = Math.min(points.length - 2, Math.max(0, this.#passed.findLastIndex((passed) => passed <= way)));
    const share = (way - this.#passed[leg]!) / (this.#passed[leg + 1]! - this.#passed[leg]!);
    return mix(points[leg]![1], points[leg + 1]![1], Math.min(1, Math.max(0, share)));
  }
}
