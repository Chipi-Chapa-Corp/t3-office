import type { Quad } from "../plan.ts";
import { Path, type Waypoint } from "./path.ts";

export const LANE_WIDTH = 2.8;
export const STOP_SETBACK = 3.1;
const SAME_SPACE = 2.1;
const SAMPLE = 0.5;
const REVERSE = -0.9;
export const SWING_FROM = 12;
export const SWING_FULL = 5.5;
const SWING_RADIUS = 16;
const TURNS_BACK = { radius: 2.4, from: 1.8 } as const;

export interface Lane {
  readonly axis: "x" | "z";
  readonly fixed: number;
  readonly direction: 1 | -1;
  readonly from: number;
  readonly to: number;
}

export interface Crossing {
  readonly stripes: Quad;
  readonly walk: Lane["axis"];
}

export type BayName = "market" | "park";

export interface Bay {
  readonly lane: number;
  readonly spots: readonly number[];
  readonly depth: number;
}

export interface Halt {
  readonly lane: number;
  readonly at: number;
  readonly name: string;
  readonly shelter: { readonly x: number; readonly z: number };
}

export interface StreetPlan {
  readonly lanes: readonly Lane[];
  readonly junctions: readonly Quad[];
  readonly crossings: readonly Crossing[];
  readonly bays: Readonly<Record<BayName, Bay>>;
  readonly halts: readonly Halt[];
}

export type Turn = "straight" | "left" | "right";

export interface Handling {
  readonly aside: number;
  readonly swing: number;
  readonly right: number;
  readonly left: number;
  readonly berth: number;
}

export const CAR_HANDLING: Handling = { aside: 0, swing: 0.75, right: 3.4, left: 5.2, berth: 0.55 };
export const TRAM_HANDLING: Handling = { ...CAR_HANDLING, berth: 0.2 };
export const BICYCLE_HANDLING: Handling = { aside: -0.95, swing: 0.45, right: 2.2, left: 5.2, berth: 0.55 };

export function laneYaw({ axis, direction }: Lane): number {
  return axis === "x" ? (direction * Math.PI) / 2 : direction === 1 ? 0 : Math.PI;
}

export function alongLane({ axis, from, direction }: Lane, spot: { readonly x: number; readonly z: number }): number {
  return (spot[axis] - from) * direction;
}

export function spotOnLane(lane: Lane, along: number, aside: number): { readonly x: number; readonly z: number } {
  const [on, across] = [lane.from + lane.direction * along, lane.fixed];
  return lane.axis === "x" ? { x: on, z: across - lane.direction * aside } : { x: across + lane.direction * aside, z: on };
}

export function turnBetween(from: Lane, to: Lane): Turn {
  if (from === to) return "straight";
  return Math.sin(laneYaw(to) - laneYaw(from)) < -Math.SQRT1_2 ? "right" : "left";
}

const isReturn = (from: Lane, to: Lane): boolean => Math.cos(laneYaw(to) - laneYaw(from)) < REVERSE;

function layReturn(lane: Lane, entry: number, aside: number): Waypoint[] {
  const { radius, from } = TURNS_BACK;
  const bulge = radius - LANE_WIDTH / 2;
  const sway = Math.acos(1 - bulge / (2 * radius));
  const cut = radius * Math.tan(sway / 2);
  const along = [from - 2 * radius * Math.sin(sway) + cut, from - cut, from + radius];
  const out = along.map((ahead, i) => ({ ...spotOnLane(lane, entry + ahead, aside - (i === 0 ? 0 : bulge)), radius }));
  const back = along.map((ahead, i) => ({ ...spotOnLane(lane, entry + ahead, LANE_WIDTH - aside + (i === 0 ? 0 : bulge)), radius }));
  return [...out, ...back.toReversed()];
}

export function spanOf({ axis, from, direction }: Lane, quad: Quad): readonly [number, number] {
  const ends = axis === "x" ? [quad.x0, quad.x1] : [quad.z0, quad.z1];
  const [a, b] = ends.map((end) => (end - from) * direction) as [number, number];
  return a < b ? [a, b] : [b, a];
}

export function crosses({ axis, fixed }: Lane, quad: Quad): boolean {
  return axis === "x" ? fixed > quad.z0 && fixed < quad.z1 : fixed > quad.x0 && fixed < quad.x1;
}

export const movement = (junction: number, from: number, to: number): string => `${junction}:${from}>${to}`;

export function layTurn(from: Lane, to: Lane, junction: Quad, { aside, swing, right, left }: Handling, free: number) {
  const turn = turnBetween(from, to);
  const [entry, leave] = [spanOf(from, junction)[0], spanOf(to, junction)[1]];
  if (turn === "straight") return { turn, entry, leave, drift: 0, before: [], corner: [] };
  if (isReturn(from, to)) return { turn, entry, leave, drift: 0, before: [], corner: layReturn(from, entry, aside) };
  const drift = turn === "right" && entry - free > SWING_FROM ? swing : 0;
  const corner = (extra: number) => {
    const along = alongLane(from, spotOnLane(to, 0, aside));
    return { ...spotOnLane(from, along, aside + extra), radius: turn === "right" ? right : left };
  };
  const before = drift > 0 ? [{ ...spotOnLane(from, entry - SWING_FROM, aside), radius: SWING_RADIUS }, { ...spotOnLane(from, entry - SWING_FULL, aside + drift), radius: SWING_RADIUS }] : [];
  return { turn, entry, leave, drift, before, corner: [corner(drift)] };
}

export class Streets {
  readonly #conflicts: ReadonlySet<string>;
  readonly #numbers: ReadonlyMap<string, number>;

  constructor(
    readonly plan: StreetPlan,
    readonly conflicts = Streets.findConflicts(plan),
  ) {
    this.#conflicts = new Set(conflicts);
    this.#numbers = new Map(Streets.#nameSegments(plan).map((id, number) => [id, number]));
  }

  static findConflicts(plan: StreetPlan): readonly string[] {
    const conflicts: string[] = [];
    plan.junctions.forEach((junction, j) => {
      const moves = plan.lanes.flatMap((from, a) =>
        plan.lanes.flatMap((to, b) => {
          const isBeside = a !== b && Math.cos(laneYaw(to) - laneYaw(from)) > -REVERSE;
          return isBeside || !crosses(from, junction) || !crosses(to, junction) ? [] : [{ a, name: movement(j, a, b), trail: Streets.#trail(from, to, junction) }];
        }),
      );
      for (const one of moves) {
        for (const other of moves) {
          if (one.a === other.a) continue;
          if (one.trail.some((p) => other.trail.some((q) => Math.hypot(p.x - q.x, p.z - q.z) < SAME_SPACE))) conflicts.push(`${one.name}|${other.name}`);
        }
      }
    });
    return conflicts;
  }

  numberOf(id: string): number {
    return this.#numbers.get(id)!;
  }

  isConflict(one: string, other: string): boolean {
    return this.#conflicts.has(`${one}|${other}`);
  }

  static #nameSegments({ lanes, junctions, bays }: StreetPlan): string[] {
    const names = Object.entries(bays);
    const indices = lanes.map((_, i) => i);
    return [
      ...indices.flatMap((lane) => Array.from({ length: junctions.length + names.length + 1 }, (_, k) => `${lane}/${k}`)),
      ...junctions.flatMap((_, j) => indices.flatMap((from) => indices.map((to) => movement(j, from, to)))),
      ...names.flatMap(([name, { spots }]) => [`${name}|`, ...spots.flatMap((_, spot) => [`${name}<${spot}`, `${name}=${spot}`, `${name}>${spot}`])]),
    ];
  }

  static #trail(from: Lane, to: Lane, junction: Quad) {
    const { entry, leave, corner } = layTurn(from, to, junction, CAR_HANDLING, 0);
    const path = new Path(Path.plan([{ ...spotOnLane(from, entry - STOP_SETBACK, 0), radius: 0 }, ...corner, { ...spotOnLane(to, leave + STOP_SETBACK, 0), radius: 0 }]));
    return Array.from({ length: Math.ceil(path.length / SAMPLE) }, (_, i) => path.pointAt(i * SAMPLE));
  }
}
