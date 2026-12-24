import { mix, type Vec } from "../../world/sculptor.ts";
import { turnAt } from "./clockwork.ts";
import { apart } from "./track.ts";

export interface Whereabouts {
  readonly at: Vec;
  readonly look: number;
}

export interface Stroll extends Whereabouts {
  readonly count: number;
  readonly rested: number;
}

export const lerp = ([ax, ay, az]: Vec, [bx, by, bz]: Vec, share: number): Vec => [mix(ax, bx, share), mix(ay, by, share), mix(az, bz, share)];
export const headingTo = (from: Vec, to: Vec): number => Math.atan2(to[0] - from[0], to[2] - from[2]);

export function strollAt(clock: number, seconds: number, offset: number, pace: number, spotOf: (count: number) => Vec): Stroll {
  const { count, since } = turnAt(clock, seconds, offset);
  const [from, to] = [spotOf(count - 1), spotOf(count)];
  const walk = apart(from, to) / pace;
  return { at: lerp(from, to, Math.min(1, since / walk)), look: headingTo(from, to), count, rested: since - walk };
}

export function drawTo({ at, look }: Whereabouts, goal: Whereabouts, share: number): Whereabouts {
  return { at: lerp(at, goal.at, share), look: share > 0.5 ? goal.look : look };
}
