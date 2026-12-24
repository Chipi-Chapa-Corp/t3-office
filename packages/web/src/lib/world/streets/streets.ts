import { type Box, inBox } from "../plan.ts";
import { nearestOn, Path, type PathPlan, pointOn, type Waypoint } from "./path.ts";

export const LANE_WIDTH = 2.8;
export const STOP_SETBACK = 3.1;
const SAME_SPACE = 2.1;
const SAMPLE = 0.5;
const REVERSE = -0.9;
const ENDS_WITHIN = 1;
export const SWING_FROM = 12;
export const SWING_FULL = 5.5;
export const SWING_RADIUS = 16;
const TURNS_BACK = { radius: 2.4, from: 1.8 } as const;

export interface Lane extends PathPlan {
  readonly corners: readonly Waypoint[];
  readonly marks: readonly number[];
}

export type Phasing = "x" | "z";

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
  readonly junctions: readonly Box[];
  readonly crossings: readonly Box[];
  readonly roads: readonly Box[];
  readonly bays: Readonly<Record<BayName, Bay>>;
  readonly halts: readonly Halt[];
  readonly tramLine: TramLine;
}

export interface CalmStretch {
  readonly lane: number;
  readonly from: number;
  readonly to: number;
}

export interface TramLine {
  readonly cruise: number;
  readonly calm: readonly CalmStretch[];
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

export function layLane(corners: readonly Waypoint[]): Lane {
  return { corners, ...Path.plan(corners) };
}

export function laneYaw(lane: Lane, junction: Box): number {
  return pointOn(lane, alongLane(lane, junction)).yaw;
}

export function alongLane(lane: Lane, { x, z }: { readonly x: number; readonly z: number }): number {
  return nearestOn(lane, x, z);
}

export function spotOnLane(lane: Lane, along: number, aside: number): { readonly x: number; readonly z: number } {
  const { x, z, yaw } = pointOn(lane, along);
  return { x: x + Math.cos(yaw) * aside, z: z - Math.sin(yaw) * aside };
}

export function bendsOnLane({ corners, marks }: Lane, from: number, to: number, aside: number): Waypoint[] {
  return corners.flatMap(({ x, z, radius }, i) => {
    if (i === 0 || i === corners.length - 1 || marks[i]! < from || marks[i]! > to) return [];
    const [before, after] = [corners[i - 1]!, corners[i + 1]!];
    const [yaw, next] = [Math.atan2(x - before.x, z - before.z), Math.atan2(after.x - x, after.z - z)];
    const share = aside / (1 + Math.cos(next - yaw));
    return [{ x: x + (Math.cos(yaw) + Math.cos(next)) * share, z: z - (Math.sin(yaw) + Math.sin(next)) * share, radius: radius - aside * Math.sign(Math.sin(next - yaw)) }];
  });
}

export function parallelLane(lane: Lane, aside: number): Lane {
  const end = (along: number): Waypoint => ({ ...spotOnLane(lane, along, aside), radius: 0 });
  return layLane([end(0), ...bendsOnLane(lane, 0, lane.length, aside), end(lane.length)]);
}

export function straightBefore({ pieces }: Lane, along: number): number {
  return pieces.reduce((start, { from, bend }, i) => (from < along && bend !== 0 && i + 1 < pieces.length ? pieces[i + 1]!.from : start), 0);
}

export function phasingOf(lane: Lane, junction: Box): Phasing {
  return Math.abs(Math.sin(laneYaw(lane, junction) - junction.rotY)) > 0.5 ? "x" : "z";
}

export function turnBetween(from: Lane, to: Lane, junction: Box): Turn {
  if (from === to) return "straight";
  return Math.sin(laneYaw(to, junction) - laneYaw(from, junction)) < -Math.SQRT1_2 ? "right" : "left";
}

const isReturn = (from: Lane, to: Lane, junction: Box): boolean => Math.cos(laneYaw(to, junction) - laneYaw(from, junction)) < REVERSE;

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

export function spanOf(lane: Lane, box: Box): readonly [number, number] {
  const middle = alongLane(lane, box);
  const half = phasingOf(lane, box) === "x" ? box.halfW : box.halfD;
  return [middle - half, middle + half];
}

export function crosses(lane: Lane, box: Box): boolean {
  const { x, z } = pointOn(lane, alongLane(lane, box));
  return inBox(box, x, z);
}

export function startsAt(lane: Lane, junction: Box): boolean {
  return alongLane(lane, junction) < ENDS_WITHIN;
}

export function endsAt(lane: Lane, junction: Box): boolean {
  return alongLane(lane, junction) > lane.length - ENDS_WITHIN;
}

function alongWhereMet(from: Lane, to: Lane, junction: Box, aside: number): number {
  const along = alongLane(from, junction);
  const [here, there] = [spotOnLane(from, along, aside), spotOnLane(to, alongLane(to, junction), aside)];
  const [yaw, next] = [laneYaw(from, junction), laneYaw(to, junction)];
  return along + ((there.x - here.x) * Math.cos(next) - (there.z - here.z) * Math.sin(next)) / Math.sin(yaw - next);
}

export const movement = (junction: number, from: number, to: number): string => `${junction}:${from}>${to}`;

export function layTurn(from: Lane, to: Lane, junction: Box, { aside, swing, right, left }: Handling, free: number) {
  const turn = turnBetween(from, to, junction);
  const [entry, leave] = [spanOf(from, junction)[0], spanOf(to, junction)[1]];
  if (turn === "straight") return { turn, entry, leave, drift: 0, before: [], corner: [] };
  if (isReturn(from, to, junction)) return { turn, entry, leave, drift: 0, before: [], corner: layReturn(from, entry, aside) };
  const drift = turn === "right" && entry - free > SWING_FROM ? swing : 0;
  const met = alongWhereMet(from, to, junction, aside);
  const corner = (extra: number) => ({ ...spotOnLane(from, met, aside + extra), radius: turn === "right" ? right : left });
  const before = drift > 0 ? [{ along: entry - SWING_FROM, shift: 0 }, { along: entry - SWING_FULL, shift: drift }] : [];
  return { turn, entry, leave, drift, before, corner: [corner(drift)] };
}

export interface Crossroads {
  readonly junction: number;
  readonly enter: number;
  readonly exits: readonly { readonly lane: number; readonly leave: number; readonly turn: Turn }[];
}

export class Streets {
  readonly #conflicts: ReadonlySet<string>;
  readonly #numbers: ReadonlyMap<string, number>;
  #crossroads: readonly (readonly Crossroads[])[] | null = null;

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
          if (!crosses(from, junction) || !crosses(to, junction) || startsAt(from, junction) || endsAt(to, junction)) return [];
          const isBeside = a !== b && Math.cos(laneYaw(to, junction) - laneYaw(from, junction)) > -REVERSE;
          return isBeside ? [] : [{ a, name: movement(j, a, b), trail: Streets.#trail(from, to, junction) }];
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

  crossroadsOn(lane: number): readonly Crossroads[] {
    this.#crossroads ??= this.plan.lanes.map((from) => this.#findCrossroads(from));
    return this.#crossroads[lane]!;
  }

  #findCrossroads(from: Lane): Crossroads[] {
    const { lanes, junctions } = this.plan;
    return junctions
      .flatMap((box, junction) => {
        if (!crosses(from, box)) return [];
        const exits = lanes.flatMap((to, lane) => (to !== from && crosses(to, box) && !endsAt(to, box) ? [{ lane, leave: spanOf(to, box)[1], turn: turnBetween(from, to, box) }] : []));
        return [{ junction, enter: spanOf(from, box)[0], exits }];
      })
      .toSorted((a, b) => a.enter - b.enter);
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

  static #trail(from: Lane, to: Lane, junction: Box) {
    const { entry, leave, corner } = layTurn(from, to, junction, CAR_HANDLING, 0);
    const path = new Path(Path.plan([{ ...spotOnLane(from, entry - STOP_SETBACK, 0), radius: 0 }, ...corner, { ...spotOnLane(to, leave + STOP_SETBACK, 0), radius: 0 }]));
    return Array.from({ length: Math.ceil(path.length / SAMPLE) }, (_, i) => path.pointAt(i * SAMPLE));
  }
}
