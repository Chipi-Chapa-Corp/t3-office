import { flat, type FloorPiece, type FloorPlan, slope } from "../../world/floors.ts";
import type { Quad, Stance } from "../../world/plan.ts";
import { type LiftCall, liftHeight } from "../moving/lift.ts";
import { ESCALATOR, ESCALATOR_RUN, type Escalator, ESCALATORS, floorsAt, LEVELS, LIFT, LIFT_BRIDGE, MALL, STAIRWELL } from "./mallPlan.ts";

const LANDING_AT = STAIRWELL.x0 + 1.4;
const NEWEL = (STAIRWELL.z0 + STAIRWELL.z1) / 2;
const HALF = MALL.storey / 2;
const TREADS = 9;
const AT_REST: LiftCall = { from: 0, to: 0, at: 0 };

export interface LiftPost {
  call: LiftCall;
}

function climb({ from, x, foot, heading, goesUp }: Escalator): FloorPiece[] {
  const low = from * MALL.storey;
  const along = (start: number, end: number): Quad => {
    const [a, b] = [foot + heading * start, foot + heading * end];
    return { x0: x - ESCALATOR.tread / 2, x1: x + ESCALATOR.tread / 2, z0: Math.min(a, b), z1: Math.max(a, b) };
  };
  const carry = (pace: number) => ({ across: 0, out: heading * (goesUp ? pace : -pace) });
  const [level, sloped] = [carry(ESCALATOR.speed), carry(ESCALATOR.speed * Math.cos(ESCALATOR.slope))];
  const [begin, end] = [ESCALATOR.flat, ESCALATOR_RUN - ESCALATOR.flat];
  const high = low + MALL.storey;
  return [
    { ...flat(along(0, begin), low), drift: () => level },
    { ...slope(along(begin, end), heading < 0 ? high : low, heading < 0 ? low : high), drift: () => sloped },
    { ...flat(along(end, ESCALATOR_RUN), high), drift: () => level },
  ];
}

function flights(low: number): FloorPiece[] {
  const [front, rear] = [{ x0: LANDING_AT, x1: STAIRWELL.x1, z0: NEWEL, z1: STAIRWELL.z1 }, { x0: LANDING_AT, x1: STAIRWELL.x1, z0: STAIRWELL.z0, z1: NEWEL }];
  const [middle, high] = [low + HALF, low + MALL.storey];
  return [
    { quad: front, rise: [middle, low, middle, low], treads: TREADS },
    flat({ ...STAIRWELL, x1: LANDING_AT }, middle),
    { quad: rear, rise: [middle, high, middle, high], treads: TREADS },
  ];
}

export function planMallFloors(at: Stance, post: LiftPost = { call: AT_REST }): FloorPlan {
  return {
    ...at,
    pits: [],
    pieces: [
      ...([...LEVELS, 3] as const).flatMap((level) => floorsAt(level).map((quad) => flat(quad, level * MALL.storey))),
      ...LEVELS.flatMap((level) => flights(level * MALL.storey)),
      ...ESCALATORS.flatMap(climb),
      { ...flat({ ...LIFT.car, z0: LIFT_BRIDGE.z1 }, 0), lift: (clock) => liftHeight(post.call, clock) },
    ],
  };
}
