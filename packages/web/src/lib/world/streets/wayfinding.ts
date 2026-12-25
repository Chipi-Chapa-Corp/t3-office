import type { CabOrder } from "@t3-office/protocol";
import type { Spot } from "../townPlan.ts";
import { featuresOf, type Journey, type Route, TURNS_BACK_BEFORE } from "./route.ts";
import type { Mover } from "./rules.ts";
import { alongLane, CAR_HANDLING, crosses, endsAt, type Lane, LANE_WIDTH, spanOf, spotOnLane, startsAt, STOP_SETBACK, type StreetPlan, type Streets, SWING_FROM } from "./streets.ts";

const SETTLED = /^(\d+)\/(\d+)$/;
const EASY_BRAKING = 2;
const DECIDES_BEFORE = 1;
const CLEARS_LINE = 1;
const ENTRY_ROOM = 8;
const TURNING_COSTS = 12;
export const CAB_PACE = 1.25;
const LIGHTS_COST = 110;
const AS_NEAR = 16;
const MOST_TURNS = 8;
const KERBS_PER_LANE = 2;
const SIDE_BY_SIDE = 1;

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
  return { lanes: [lane, ...turns.map((turn) => turn.lane)], corners: turns.map(({ junction }) => junction), skip, handling: CAR_HANDLING, stays, limits: [] };
}

const opposite = ({ lanes }: StreetPlan, lane: Lane) => {
  const { x, z } = spotOnLane(lane, lane.length, LANE_WIDTH);
  return lanes.findIndex(({ corners: [start] }) => Math.hypot(start!.x - x, start!.z - z) < SIDE_BY_SIDE);
};
const leavesTown = (lane: Lane, { junctions }: StreetPlan) => !junctions.some((junction) => endsAt(lane, junction));
const comesFromAfar = (lane: Lane, { junctions }: StreetPlan) => !junctions.some((junction) => crosses(lane, junction) && startsAt(lane, junction));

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

export function findWay(streets: Streets, from: LanePlace, goal: LanePlace | null, driven: readonly number[] = []): Way | null {
  let best: Way | null = null;
  const { plan } = streets;
  const explore = (lane: number, along: number, turns: Turns, seen: readonly number[], length: number): void => {
    if (length >= (best?.length ?? Infinity) || turns.length > MOST_TURNS) return;
    const ahead = streets.crossroadsOn(lane).filter(({ enter }) => enter - STOP_SETBACK >= along);
    const end = goal ?? (leavesTown(plan.lanes[lane]!, plan) ? { lane, along: plan.lanes[lane]!.length } : null);
    if (end?.lane === lane && end.along >= along) {
      const whole = length + end.along - along + ahead.filter(({ enter }) => enter < end.along).length * LIGHTS_COST;
      if (whole < (best?.length ?? Infinity)) best = { ...end, turns, length: whole };
      return;
    }
    ahead.forEach(({ junction, enter, exits }, passed) => {
      exits.forEach(({ lane: next, leave, turn }) => {
        const hasMissedSwing = length === 0 && passed === 0 && enter - along < SWING_FROM && turn === "right";
        if (!seen.includes(next) && !hasMissedSwing) explore(next, leave + STOP_SETBACK, [...turns, { junction, lane: next }], [...seen, next], length + enter - along + TURNING_COSTS + (passed + 1) * LIGHTS_COST);
      });
    });
    const back = leavesTown(plan.lanes[lane]!, plan) ? opposite(plan, plan.lanes[lane]!) : -1;
    if (back >= 0 && !seen.includes(back)) explore(back, TURNS_BACK_BEFORE, [...turns, { junction: null, lane: back }], [...seen, back], length + plan.lanes[lane]!.length - TURNS_BACK_BEFORE - along + TURNING_COSTS + ahead.length * LIGHTS_COST);
  };
  explore(from.lane, from.along, [], [...driven, from.lane], 0);
  return best;
}

export function restingPlaces(streets: Streets, lane: number, length: number): { readonly from: number; readonly to: number }[] {
  const features = featuresOf(streets, lane);
  const room = length / 2 + CLEARS_LINE;
  const behind = [0, ...features.map(({ to }) => to)];
  const before = [...features.map(({ kind, from }) => from - (kind === "junction" ? Math.max(room, SWING_FROM - STOP_SETBACK) : room)), streets.plan.lanes[lane]!.length - room];
  return behind.map((from, i) => ({ from: from + room, to: before[i]! })).filter(({ from, to }) => to > from);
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

function withWayOut(streets: Streets, { start, ...ride }: Ride): Ride | null {
  const driven = [start.lane, ...start.turns.map(({ lane }) => lane)];
  const out = findWay(streets, ride, null, driven);
  return out && { ...ride, start: { ...start, turns: [...start.turns, ...out.turns] } };
}

export function planRide(streets: Streets, mover: Mover, goals: readonly Kerb[], walksLike: number): Ride | null {
  const { start, ...here } = takeBearing(streets, mover);
  const nearest = { ...here, along: here.along + brakingRoom(mover.speed) };
  const rides = goals.flatMap((goal): Ride[] => {
    const way = findWay(streets, goal.lane === here.lane && goal.along > here.along ? nearest : here, goal);
    const ride = way && withWayOut(streets, { ...way, walk: goal.walk, start: { ...start, turns: [...start.turns, ...way.turns] } });
    return ride ? [ride] : [];
  });
  return rides.toSorted((a, b) => a.length + a.walk * walksLike - b.length - b.walk * walksLike)[0] ?? null;
}

export function planEntry(streets: Streets, movers: readonly Mover[], goal: Kerb): Ride | null {
  const isClear = (lane: number) => movers.every(({ segment, at, build }) => segment.id !== `${lane}/0` || at - segment.start > build.length + ENTRY_ROOM);
  const ways = streets.plan.lanes.flatMap((entry, lane): Ride[] => {
    const way = comesFromAfar(entry, streets.plan) && isClear(lane) ? findWay(streets, { lane, along: 0 }, goal) : null;
    const ride = way && withWayOut(streets, { ...way, walk: goal.walk, start: { lane, skip: 0, turns: way.turns } });
    return ride ? [ride] : [];
  });
  return ways.toSorted((a, b) => a.length - b.length)[0] ?? null;
}

export function takeOver(from: Mover, route: Route, order: Pick<CabOrder, "at" | "speed">): Mover {
  const at = route.locate(from.segment, from.at, 0) ?? order.at;
  const next = from.route.gates[from.granted - 1];
  const passed = route.gates.filter(({ line }) => line < at);
  const promised = next && next.line >= from.at && route.gates[passed.length]?.movement === next.movement ? 1 : 0;
  return { ...from, cruise: from.build.cruise * CAB_PACE, route, at, segment: route.segmentAt(at), granted: passed.length + promised, called: 0, stood: 0, waited: 0, passing: [] };
}
