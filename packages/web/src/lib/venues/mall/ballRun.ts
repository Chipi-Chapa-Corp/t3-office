import type { Vec } from "../../world/sculptor.ts";

export const BALL = 0.14;
export const RUN = { x: 0, z: -15.9, reach: 2.55, top: 8.95, basin: 0.62 } as const;
const GRAVITY = 9.8;
const DRAG = 0.24;
const PUSH = 0.9;
const SAMPLE = 0.09;
const TAU = Math.PI * 2;

export type Piece = "track" | "chimes" | "bowl" | "fall";

interface Stretch {
  readonly piece: Piece;
  readonly length: number;
  at(share: number): Vec;
}

export interface Strike {
  readonly time: number;
  readonly note: number;
  readonly at: Vec;
}

export interface BallRun {
  readonly path: readonly Vec[];
  readonly pieces: readonly Piece[];
  readonly times: Float64Array;
  readonly strikes: readonly Strike[];
  readonly seconds: number;
}

const around = (radius: number, turn: number, y: number): Vec => [RUN.x + Math.sin(turn) * radius, y, RUN.z + Math.cos(turn) * radius];

function spiral(from: number, turns: number, high: number, low: number, r0: number, r1: number, piece: Piece = "track"): Stretch {
  const wide = (Math.abs(turns) * TAU * (r0 + r1)) / 2;
  return {
    piece,
    length: Math.hypot(wide, high - low, r1 - r0),
    at: (share) => around(r0 + (r1 - r0) * share, (from + turns * share) * TAU, high + (low - high) * share),
  };
}

const HOPS = 8;
const CHIME_DROP = 1.3;

function chimeStair(from: number, turns: number, high: number, radius: number): Stretch {
  const drop = CHIME_DROP / HOPS;
  return {
    piece: "chimes",
    length: Math.abs(turns) * TAU * radius + CHIME_DROP,
    at: (share) => {
      const hop = Math.min(HOPS - 1, Math.floor(share * HOPS));
      const t = share * HOPS - hop;
      const bounce = 4 * t * (1 - t) * 0.16;
      return around(radius, (from + turns * share) * TAU, high - drop * (hop + t * t) + bounce);
    },
  };
}

const BOWL_TURNS = 3.5;

function bowl(from: number, high: number): Stretch {
  const [wide, narrow] = [1.35, 0.17];
  const radiusAt = (share: number) => wide + (narrow - wide) * share;
  return {
    piece: "bowl",
    length: (BOWL_TURNS * TAU * (wide + narrow)) / 2,
    at: (share) => around(radiusAt(share), (from + BOWL_TURNS * share) * TAU, bowlHeight(radiusAt(share)) + high),
  };
}

export const BOWL = { y: 5.35, rim: 1.5, throat: 0.17, depth: 0.8 } as const;

export function bowlHeight(radius: number): number {
  return BOWL.depth * (Math.log(radius / BOWL.throat) / Math.log(BOWL.rim / BOWL.throat));
}

function between(a: Vec, b: Vec, piece: Piece): Stretch {
  return { piece, length: Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), at: (share) => [a[0] + (b[0] - a[0]) * share, a[1] + (b[1] - a[1]) * share, a[2] + (b[2] - a[2]) * share] };
}

function joinUp(a: Vec, leaving: Vec, b: Vec, arriving: Vec, pull: number): Stretch {
  const at = (t: number): Vec => {
    const [u, v] = [1 - t, t];
    const weigh = (axis: 0 | 1 | 2) => u * u * u * a[axis] + 3 * u * u * v * (a[axis] + leaving[axis] * pull) + 3 * u * v * v * (b[axis] - arriving[axis] * pull) + v * v * v * b[axis];
    return [weigh(0), weigh(1), weigh(2)];
  };
  let length = 0;
  for (let i = 1; i <= 24; i += 1) {
    const [p, q] = [at((i - 1) / 24), at(i / 24)];
    length += Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]);
  }
  return { piece: "track", length, at };
}

function headingAt({ at }: Stretch, share: number): Vec {
  const [p, q] = [at(Math.max(0, share - 0.004)), at(Math.min(1, share + 0.004))];
  const long = Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]);
  return [(q[0] - p[0]) / long, (q[1] - p[1]) / long, (q[2] - p[2]) / long];
}

function link(a: Stretch, b: Stretch, pull: number): Stretch {
  return joinUp(a.at(1), headingAt(a, 1), b.at(0), headingAt(b, 0), pull);
}

function layOut(): Stretch[] {
  const chute = between([0, RUN.top, -11.45], [0, RUN.top - 0.12, -12.35], "track");
  const high = spiral(0.12, 1.3, 8.6, 7.75, RUN.reach, RUN.reach);
  const stair = chimeStair(1.42, 0.52, 7.7, RUN.reach);
  const inward = spiral(2.02, 0.35, 6.32, 6.2, 2.3, 1.75);
  const vortex = bowl(2.45, BOWL.y);
  const drop = between([RUN.x, BOWL.y, RUN.z], [RUN.x, 4.72, RUN.z], "fall");
  const low = spiral(0.3, 2.1, 4.35, 2.75, 1.5, RUN.reach);
  const lastStair = chimeStair(2.4, 0.56, 2.7, RUN.reach);
  const home = spiral(3.02, 0.6, 1.32, 1.12, 2.35, 1.5);
  const splash = between(home.at(1), [RUN.x, RUN.basin, RUN.z], "fall");
  return [
    chute, link(chute, high, 0.7), high, stair, link(stair, inward, 0.3), inward, link(inward, vortex, 0.3), vortex,
    between(vortex.at(1), drop.at(0), "fall"), drop, link(drop, low, 0.5), low, lastStair, link(lastStair, home, 0.3), home, splash,
  ];
}

const SCALE = [0, 2, 4, 7, 9, 12, 14, 16] as const;

export function rollBall(): BallRun {
  const path: Vec[] = [];
  const pieces: Piece[] = [];
  const times: number[] = [];
  const strikes: Strike[] = [];
  let [time, speed] = [0, 0.4];
  for (const { piece, length, at } of layOut()) {
    const steps = Math.max(2, Math.ceil(length / SAMPLE));
    if (piece === "chimes") speed = 1.5;
    let hop = 0;
    for (let i = path.length === 0 ? 0 : 1; i <= steps; i += 1) {
      const next = at(i / steps);
      const last = path.at(-1);
      if (last) {
        const long = Math.hypot(next[0] - last[0], next[1] - last[1], next[2] - last[2]);
        if (piece !== "chimes") speed = Math.max(PUSH, Math.sqrt(Math.max(0, speed * speed + 2 * GRAVITY * (last[1] - next[1]) - (piece === "fall" ? 0 : 2 * DRAG * speed * long))));
        time += long / speed;
      }
      if (piece === "chimes" && Math.floor((i / steps) * HOPS) > hop) {
        hop += 1;
        strikes.push({ time, note: SCALE[HOPS - hop]!, at: next });
      }
      path.push(next);
      pieces.push(piece);
      times.push(time);
    }
  }
  return { path, pieces, times: Float64Array.from(times), strikes, seconds: time };
}

export function ballAt({ path, times, seconds }: BallRun, elapsed: number): Vec | null {
  if (elapsed < 0 || elapsed > seconds) return null;
  let [low, high] = [0, times.length - 1];
  while (high - low > 1) {
    const middle = (low + high) >> 1;
    if (times[middle]! <= elapsed) low = middle;
    else high = middle;
  }
  const [a, b] = [path[low]!, path[high]!];
  const share = Math.min(1, (elapsed - times[low]!) / Math.max(1e-6, times[high]! - times[low]!));
  return [a[0] + (b[0] - a[0]) * share, a[1] + (b[1] - a[1]) * share, a[2] + (b[2] - a[2]) * share];
}
