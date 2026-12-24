import { Path, type PathPlan, type Waypoint } from "./path.ts";
import { type Bay, type BayName, bendsOnLane, crosses, endsAt, type Handling, type Lane, LANE_WIDTH, layReturn, layTurn, movement, type Phasing, phasingOf, spanOf, spotOnLane, STOP_SETBACK, straightBefore, type Streets, SWING_RADIUS, type Turn } from "./streets.ts";

const TAIL_CLEARS_AFTER = 6;
export const TURNS_BACK_BEFORE = 4;
const SIGNAL_AHEAD = 24;
export const PULL_IN = 9.5;
export const PULL_OUT = 8.5;
const STANDS_WITHIN = 1;
const LEAVES_AFTER = 0.3;
const BAY_RADIUS = 7;
const KERB_GAP = 0.1;
const BERTH_FROM = 1.5;
const BERTH_FULL = 6.5;
const BERTH_RADIUS = 24;
const SIDE_PULL = 2.6;
const STRAIGHTEST = 1e-3;
const ALWAYS = Number.MAX_VALUE;
const PASSES = "|";
const BAY_SEGMENT = /[|<=>]/;

export interface Gate {
  readonly junction: number;
  readonly movement: string;
  readonly approach: number;
  readonly exit: number;
  readonly axis: Phasing;
  readonly turn: Turn;
  readonly swing: number;
  readonly line: number;
  readonly clear: number;
  readonly pace: number;
}

export interface Segment {
  readonly id: string;
  readonly number: number;
  readonly start: number;
  readonly skipped: number;
}

export interface Call {
  readonly at: number;
  readonly hold: number;
  readonly isAside: boolean;
}

export interface Signal {
  readonly side: "left" | "right";
  readonly from: number;
  readonly to: number;
}

export type Stay =
  | { readonly lane: number; readonly along: number; readonly hold: number }
  | { readonly bay: BayName; readonly spot: number; readonly halfWidth: number; readonly hold: number };

export interface Journey {
  readonly lanes: readonly number[];
  readonly corners: readonly (number | null)[] | null;
  readonly skip: number;
  readonly handling: Handling;
  readonly stays: readonly Stay[];
  readonly limits: readonly Limit[];
}

type Feature = { readonly from: number; readonly to: number } & ({ readonly kind: "junction"; readonly index: number } | { readonly kind: "bay"; readonly name: BayName; readonly bay: Bay });

export interface Limit {
  readonly from: number;
  readonly to: number;
  readonly pace: number;
}

type Stretch = Omit<Limit, "pace">;

interface Cut {
  readonly id: string;
  readonly mark: number;
  readonly skipped: number;
}

interface Place {
  readonly start: number;
  readonly until: number;
}

export function featuresOf({ plan }: Streets, index: number): Feature[] {
  const lane = plan.lanes[index]!;
  const junctions = plan.junctions.flatMap((quad, j): Feature[] => {
    const [from, to] = spanOf(lane, quad);
    return crosses(lane, quad) ? [{ kind: "junction", index: j, from: from - STOP_SETBACK, to: to + STOP_SETBACK }] : [];
  });
  const bays = (Object.entries(plan.bays) as [BayName, Bay][]).flatMap(([name, bay]): Feature[] =>
    bay.lane === index ? [{ kind: "bay", name, bay, from: Math.min(...bay.spots) - PULL_IN, to: Math.max(...bay.spots) + PULL_OUT }] : [],
  );
  return [...junctions, ...bays].sort((a, b) => a.from - b.from);
}

export interface RoutePlan {
  readonly path: PathPlan;
  readonly segments: readonly Segment[];
  readonly gates: readonly Gate[];
  readonly calls: readonly Call[];
  readonly signals: readonly Signal[];
  readonly limits: readonly Limit[];
  readonly places: readonly (Place | null)[];
}

export class Route {
  readonly path: Path;
  readonly segments: readonly Segment[];
  readonly gates: readonly Gate[];
  readonly calls: readonly Call[];
  readonly signals: readonly Signal[];
  readonly limits: readonly Limit[];
  readonly atBays: readonly Stretch[];

  constructor(readonly plan: RoutePlan) {
    this.path = new Path(plan.path);
    this.segments = plan.segments;
    this.gates = plan.gates;
    this.calls = plan.calls;
    this.signals = plan.signals;
    this.limits = plan.limits;
    this.atBays = plan.segments.flatMap(({ id, start }, i) => (BAY_SEGMENT.test(id) ? [{ from: start, to: plan.segments[i + 1]!.start }] : []));
  }

  static plan(streets: Streets, { lanes, corners, skip, handling, stays, limits: ordered }: Journey): RoutePlan {
    const { plan } = streets;
    const waypoints: Waypoint[] = [];
    const cuts: Cut[] = [];
    const bends: number[] = [];
    const likenesses: { readonly id: string; readonly mark: number; readonly offset: number; readonly until: number }[] = [];
    const gates: (Omit<Gate, "line" | "clear" | "pace"> & { readonly mark: number; readonly end: number })[] = [];
    const calls: (Omit<Call, "at"> & { readonly mark: number })[] = [];
    const returns: { readonly mark: number; readonly end: number }[] = [];
    let last: { readonly lane: Lane; readonly along: number } | null = null;
    const put = (lane: Lane, along: number, shift = 0, radius = 0) => {
      if (last?.lane === lane) for (const bend of bendsOnLane(lane, last.along, along, handling.aside)) bends.push(waypoints.push(bend) - 1);
      last = { lane, along };
      return waypoints.push({ ...spotOnLane(lane, along, handling.aside + shift), radius }) - 1;
    };
    const cut = (id: string, mark: number, skipped = 0) => cuts.push({ id, mark, skipped });

    const passBay = (lane: Lane, { name, bay, from, to }: Extract<Feature, { kind: "bay" }>) => {
      const stay = stays.find((other) => "bay" in other && other.bay === name);
      const mark = put(lane, from);
      if (!stay || !("bay" in stay)) {
        cut(`${name}${PASSES}`, mark);
        bay.spots.forEach((along, spot) => {
          likenesses.push({ id: `${name}<${spot}`, mark, offset: 0, until: ALWAYS }, { id: `${name}>${spot}`, mark, offset: along + LEAVES_AFTER - from, until: ALWAYS });
        });
        for (const [along, shift] of [[from + BERTH_FROM, 0], [from + BERTH_FULL, handling.berth], [to - BERTH_FULL, handling.berth], [to - BERTH_FROM, 0]] as const) put(lane, along, shift, BERTH_RADIUS);
        return;
      }
      const along = bay.spots[stay.spot]!;
      const shift = stay.halfWidth + KERB_GAP - LANE_WIDTH / 2 - bay.depth;
      cut(`${name}<${stay.spot}`, mark);
      likenesses.push({ id: `${name}${PASSES}`, mark, offset: 0, until: ALWAYS });
      put(lane, along - 9, 0, BAY_RADIUS);
      put(lane, along - 4.6, shift * 0.8, BAY_RADIUS);
      put(lane, along - 1.8, shift, BAY_RADIUS);
      const arrival = put(lane, along - STANDS_WITHIN, shift);
      cut(`${name}=${stay.spot}`, arrival);
      bay.spots.forEach((other, spot) => likenesses.push({ id: `${name}=${spot}`, mark: arrival, offset: other - along, until: ALWAYS }));
      calls.push({ mark: put(lane, along, shift), hold: stay.hold, isAside: true });
      cut(`${name}>${stay.spot}`, put(lane, along + LEAVES_AFTER, shift, BAY_RADIUS));
      put(lane, along + 6.5, 0, BAY_RADIUS);
    };

    const callAtRest = (index: number) => {
      for (const stay of stays) if ("lane" in stay && stay.lane === index && stay.along > start) calls.push({ mark: put(plan.lanes[index]!, stay.along), hold: stay.hold, isAside: false });
    };

    const turnBack = (from: Lane, to: number) => {
      const [mark, end] = layReturn(from, from.length - TURNS_BACK_BEFORE, handling.aside).map((corner) => waypoints.push(corner) - 1) as [number, number];
      bends.push(mark, end);
      returns.push({ mark, end });
      cut(`${to}/0`, end, TURNS_BACK_BEFORE);
      last = { lane: plan.lanes[to]!, along: TURNS_BACK_BEFORE };
      start = TURNS_BACK_BEFORE;
    };

    let start = skip === 0 ? 0 : featuresOf(streets, lanes[0]!)[skip - 1]!.to;
    cut(`${lanes[0]!}/${skip}`, put(plan.lanes[lanes[0]!]!, start));
    for (const [leg, index] of lanes.entries()) {
      const lane = plan.lanes[index]!;
      const next = lanes[leg + 1];
      for (const [k, feature] of featuresOf(streets, index).entries()) {
        if (feature.from < start) continue;
        for (const stay of stays) {
          if ("lane" in stay && stay.lane === index && stay.along > start && stay.along < feature.from) calls.push({ mark: put(lane, stay.along), hold: stay.hold, isAside: false });
        }
        const free = start;
        start = feature.to;
        if (feature.kind === "bay") {
          passBay(lane, feature);
          cut(`${index}/${k + 1}`, put(lane, start));
          continue;
        }
        const quad = plan.junctions[feature.index]!;
        const isCorner = corners === null || corners[leg] === feature.index;
        const to = next !== undefined && isCorner && crosses(plan.lanes[next]!, quad) && !endsAt(plan.lanes[next]!, quad) ? next : index;
        const { turn, before, corner, leave, drift } = layTurn(lane, plan.lanes[to]!, quad, handling, Math.max(free, straightBefore(lane, feature.from)) + 1);
        for (const { along, shift } of before) put(lane, along, shift, SWING_RADIUS);
        const mark = put(lane, feature.from, drift);
        cut(movement(feature.index, index, to), mark);
        plan.lanes.forEach((_, other) => likenesses.push({ id: movement(feature.index, index, other), mark, offset: 0, until: TAIL_CLEARS_AFTER }));
        waypoints.push(...corner);
        start = leave + STOP_SETBACK;
        const end = put(plan.lanes[to]!, start);
        gates.push({ junction: feature.index, movement: movement(feature.index, index, to), approach: index, exit: to, axis: phasingOf(lane, quad), turn, swing: drift, mark, end });
        const passed = featuresOf(streets, to).findIndex((other) => other.kind === "junction" && other.index === feature.index);
        cut(`${to}/${passed + 1}`, end);
        if (to !== index) break;
      }
      if (next !== undefined && corners?.[leg] === null) {
        callAtRest(index);
        turnBack(lane, next);
      }
    }
    const way = plan.lanes[lanes.at(-1)!]!;
    callAtRest(lanes.at(-1)!);
    put(way, way.length);

    const { marks, ...path } = Path.plan(waypoints);
    const laid = new Path(path);
    const at = (mark: number) => marks[mark]!;
    const segments = cuts.map(({ id, mark, skipped }) => ({ id, number: streets.numberOf(id), start: at(mark), skipped }));
    const passed = gates.map(({ mark, end, ...gate }) => {
      const [line, clear] = [at(mark), at(end)];
      return { ...gate, line, clear, pace: Math.sqrt(SIDE_PULL / Math.max(STRAIGHTEST, laid.sharpestBend(line, clear))) };
    });
    const limits = bends.map((mark): Limit => {
      const [from, to] = laid.pieceAround(at(mark));
      return { from, to, pace: Math.sqrt(SIDE_PULL * waypoints[mark]!.radius) };
    });
    limits.push(...ordered);
    const halts = calls.map(({ mark, ...call }) => ({ ...call, at: at(mark) }));
    const places: (Place | null)[] = [];
    for (const { id, mark, offset, until } of likenesses) places[streets.numberOf(id)] = { start: at(mark) + offset, until };
    for (const { number, start: from, skipped } of segments) places[number] = { start: from - skipped, until: ALWAYS };
    return {
      path,
      segments,
      gates: passed,
      calls: halts,
      signals: [
        ...passed.flatMap(({ turn, line, clear }): Signal[] => (turn === "straight" ? [] : [{ side: turn, from: line - SIGNAL_AHEAD, to: clear - 1 }])),
        ...returns.map(({ mark, end }): Signal => ({ side: "left", from: at(mark) - SIGNAL_AHEAD, to: at(end) })),
        ...halts.flatMap(({ at: place, isAside }): Signal[] => (isAside ? [{ side: "right", from: place - SIGNAL_AHEAD, to: place - 0.4 }, { side: "left", from: place, to: place + PULL_OUT }] : [])),
      ],
      limits,
      places: Array.from(places, (place) => place ?? null),
    };
  }

  segmentAt(at: number): Segment {
    let i = this.segments.length - 1;
    while (i > 0 && this.segments[i]!.start > at) i -= 1;
    return this.segments[i]!;
  }

  locate({ number, start, skipped }: Segment, at: number, tail: number): number | null {
    const place = this.plan.places[number];
    const along = at - start + skipped;
    return place && along - tail < place.until ? place.start + along : null;
  }
}
