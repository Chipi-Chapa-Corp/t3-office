import type { CabOrder } from "@t3-office/protocol";
import type { Spot } from "../townPlan.ts";
import { featuresOf, type Journey, type Route } from "./route.ts";
import type { Mover } from "./rules.ts";
import { alongLane, CAR_HANDLING, crosses, LANE_WIDTH, spanOf, spotOnLane, STOP_SETBACK, type Streets, SWING_FROM, turnBetween } from "./streets.ts";

const SETTLED = /^(\d+)\/(\d+)$/;
const EASY_BRAKING = 2;
const DECIDES_BEFORE = 1;
const CLEARS_LINE = 1;
const ENTRY_ROOM = 8;
const TURNING_COSTS = 12;
const LIGHTS_COST = 50;
const AS_NEAR = 16;
const MOST_TURNS = 8;
const KERBS_PER_LANE = 2;

export type Turns = CabOrder["turns"];
type Start = Pick<CabOrder, "lane" | "skip" | "turns">;

export interface LanePlace {
  readonly lane: number;
  readonly along: number;
}

export interface Way extends LanePlace {
  readonly turns: Turns;
  readonly length: number;
}

export interface Kerb extends LanePlace {
  readonly walk: number;
}

export interface Ride extends Way {
  readonly start: Start;
  readonly walk: number;
}

interface Bearing extends LanePlace {
  readonly start: Start;
}

const brakingRoom = (speed: number) => (speed * speed) / (2 * EASY_BRAKING);

export function journeyOf({ lane, skip, turns, stays }: Pick<CabOrder, "lane" | "skip" | "turns" | "stays">): Journey {
  return { lanes: [lane, ...turns.map((turn) => turn.lane)], corners: turns.map(({ junction }) => junction), skip, handling: CAR_HANDLING, stays };
}

export function takeBearing({ plan }: Streets, { route, at, speed }: Mover): Bearing {
  const [settled, lane, skip] = route.segments.flatMap((segment) => {
    const [id, on, passed] = SETTLED.exec(segment.id) ?? [];
    return id && segment.start <= at ? [[segment, Number(on), Number(passed)] as const] : [];
  }).at(-1)!;
  const bound = route.gates.filter(({ line, clear }) => clear > settled.start && line <= at + brakingRoom(speed) + DECIDES_BEFORE);
  const turns = bound.flatMap(({ junction, approach, exit }) => (approach === exit ? [] : [{ junction, lane: exit }]));
  const last = bound.at(-1);
  const heading = last?.exit ?? lane;
  const along = last && last.clear > at ? spanOf(plan.lanes[heading]!, plan.junctions[last.junction]!)[1] + STOP_SETBACK : alongLane(plan.lanes[heading]!, route.path.pointAt(at));
  return { lane: heading, along, start: { lane, skip, turns } };
}

export function findWay({ plan }: Streets, from: LanePlace, goal: LanePlace): Way | null {
  let best: Way | null = null;
  const metOn = plan.lanes.map((lane) => plan.junctions.flatMap((quad, junction) => (crosses(lane, quad) ? [{ junction, quad, enter: spanOf(lane, quad)[0] }] : [])).toSorted((a, b) => a.enter - b.enter));
  const explore = (lane: number, along: number, turns: Turns, seen: readonly number[], length: number): void => {
    if (length >= (best?.length ?? Infinity) || turns.length > MOST_TURNS) return;
    const ahead = metOn[lane]!.filter(({ enter }) => enter - STOP_SETBACK >= along);
    if (lane === goal.lane && goal.along >= along) {
      const whole = length + goal.along - along + ahead.filter(({ enter }) => enter < goal.along).length * LIGHTS_COST;
      if (whole < (best?.length ?? Infinity)) best = { ...goal, turns, length: whole };
      return;
    }
    ahead.forEach(({ junction, quad, enter }, passed) => {
      plan.lanes.forEach((other, next) => {
        const hasMissedSwing = length === 0 && passed === 0 && enter - along < SWING_FROM && turnBetween(plan.lanes[lane]!, other) === "right";
        if (!seen.includes(next) && !hasMissedSwing && crosses(other, quad)) explore(next, spanOf(other, quad)[1] + STOP_SETBACK, [...turns, { junction, lane: next }], [...seen, next], length + enter - along + TURNING_COSTS + (passed + 1) * LIGHTS_COST);
      });
    });
  };
  explore(from.lane, from.along, [], [from.lane], 0);
  return best;
}

export function restingPlaces(streets: Streets, lane: number, length: number): { readonly from: number; readonly to: number }[] {
  const { from: start, to: end } = streets.plan.lanes[lane]!;
  const features = featuresOf(streets, lane);
  const [behind, before] = [[0, ...features.map(({ to }) => to)], [...features.map(({ from }) => from), Math.abs(end - start)]];
  return behind.map((from, i) => ({ from: from + length / 2 + CLEARS_LINE, to: before[i]! - length / 2 - CLEARS_LINE })).filter(({ from, to }) => to > from);
}

export function restingPlacesNear(streets: Streets, [x, z]: Spot, length: number): Kerb[] {
  const kerbs = streets.plan.lanes.flatMap((lane, index) => {
    const wanted = alongLane(lane, { x, z });
    const places = restingPlaces(streets, index, length).map(({ from, to }) => {
      const along = Math.max(from, Math.min(to, wanted));
      const kerb = spotOnLane(lane, along, -LANE_WIDTH / 2);
      return { lane: index, along, walk: Math.hypot(kerb.x - x, kerb.z - z) };
    });
    return places.toSorted((a, b) => a.walk - b.walk).slice(0, KERBS_PER_LANE);
  });
  const nearest = Math.min(...kerbs.map(({ walk }) => walk));
  return kerbs.filter(({ walk }) => walk < nearest + AS_NEAR);
}

export function isDeadEnd({ plan }: Streets, { lane, along }: LanePlace): boolean {
  const here = plan.lanes[lane]!;
  return plan.junctions.every((quad) => !crosses(here, quad) || spanOf(here, quad)[0] - STOP_SETBACK < along + DECIDES_BEFORE);
}

export function planRide(streets: Streets, mover: Mover, goals: readonly Kerb[], walksLike: number): Ride | null {
  const { start, ...here } = takeBearing(streets, mover);
  const nearest = { ...here, along: here.along + brakingRoom(mover.speed) };
  const rides = goals.flatMap((goal): Ride[] => {
    const way = findWay(streets, goal.lane === here.lane && goal.along > here.along ? nearest : here, goal);
    return way ? [{ ...way, walk: goal.walk, start: { ...start, turns: [...start.turns, ...way.turns] } }] : [];
  });
  return rides.toSorted((a, b) => a.length + a.walk * walksLike - b.length - b.walk * walksLike)[0] ?? null;
}

export function planEntry(streets: Streets, movers: readonly Mover[], goal: Kerb): Ride | null {
  const isClear = (lane: number) => movers.every(({ segment, at, build }) => segment.id !== `${lane}/0` || at - segment.start > build.length + ENTRY_ROOM);
  const ways = streets.plan.lanes.flatMap((_, lane): Ride[] => {
    const way = isClear(lane) ? findWay(streets, { lane, along: 0 }, goal) : null;
    return way ? [{ ...way, walk: goal.walk, start: { lane, skip: 0, turns: way.turns } }] : [];
  });
  return ways.toSorted((a, b) => a.length - b.length)[0] ?? null;
}

export function takeOver(from: Mover, route: Route, order: Pick<CabOrder, "at" | "speed">): Mover {
  const at = route.locate(from.segment, from.at, 0) ?? order.at;
  const next = from.route.gates[from.granted - 1];
  const passed = route.gates.filter(({ line }) => line < at);
  const promised = next && next.line >= from.at && route.gates[passed.length]?.movement === next.movement ? 1 : 0;
  return { ...from, route, at, segment: route.segmentAt(at), granted: passed.length + promised, called: 0, stood: 0, waited: 0, passing: [] };
}
