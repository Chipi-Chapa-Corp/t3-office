import type { Quad } from "../../world/plan.ts";
import type { Enclosure, Space } from "../hall.ts";
import { POST, postAt } from "./ballPosts.ts";
import { COLUMN, COLUMNS, railsAt, troughsAt } from "./mallEdges.ts";
import { BRIDGE, climbAlong, DECK, ENTRANCE, ESCALATOR, ESCALATOR_RUN, type Escalator, ESCALATORS, HALL, INSIDE, LEVELS, LIFT, MALL, RAILING, SIDE_DOOR, STAIRWELL, UNITS, WELL } from "./mallPlan.ts";

const [HALF, BACK] = [MALL.w / 2, -MALL.d];
const RAIL = 0.05;
const TROUGH = { long: 1.05, deep: 0.17, high: 0.42 } as const;
const SHAFT = 0.15;
const STRIDE = 0.5;
const UNDERSIDE = 0.75;
const BELOW_THE_TREAD = 0.3;
const HANDRAIL = 1;
const PIER = { x0: WELL.x1 - 0.08, x1: WELL.x1 + 0.98, out: 0.6 } as const;
const JAMB = { w: 0.26, out: 0.2 } as const;
const ROOM_HEIGHT = MALL.storey - MALL.slab;

const stand = (quad: Quad, low: number, high: number): Space => ({ quad, low, high });
const across = (x0: number, x1: number, low: number, high: number): Space => stand({ x0, x1, z0: INSIDE.z1, z1: 0 }, low, high);
const beside = (z0: number, z1: number, low: number, high: number): Space => stand({ x0: -HALF, x1: INSIDE.x0, z0, z1 }, low, high);
const around = (x: number, z: number, reach: number): Quad => ({ x0: x - reach, x1: x + reach, z0: z - reach, z1: z + reach });

const SHELL: readonly Space[] = [
  across(-HALF, ENTRANCE.x0, 0, DECK),
  across(ENTRANCE.x1, HALF, 0, DECK),
  across(ENTRANCE.x0, ENTRANCE.x1, ENTRANCE.h, DECK),
  beside(BACK, SIDE_DOOR.z0, 0, DECK),
  beside(SIDE_DOOR.z1, 0, 0, DECK),
  beside(SIDE_DOOR.z0, SIDE_DOOR.z1, SIDE_DOOR.h, DECK),
  stand({ x0: INSIDE.x1, x1: HALF, z0: BACK, z1: 0 }, 0, DECK),
  stand({ x0: -HALF, x1: HALF, z0: BACK, z1: INSIDE.z0 }, 0, DECK),
  stand({ x0: HALL.x0, x1: HALL.x1, z0: HALL.z0 - RAIL, z1: HALL.z0 + RAIL }, 0, ROOM_HEIGHT),
  stand(STAIRWELL, 0, DECK),
  stand({ x0: -PIER.x1, x1: -PIER.x0, z0: 0, z1: PIER.out }, 0, DECK),
  stand({ x0: PIER.x0, x1: PIER.x1, z0: 0, z1: PIER.out }, 0, DECK),
  stand({ x0: -HALF - JAMB.out, x1: -HALF, z0: SIDE_DOOR.z0 - JAMB.w, z1: SIDE_DOOR.z0 }, 0, SIDE_DOOR.h),
  stand({ x0: -HALF - JAMB.out, x1: -HALF, z0: SIDE_DOOR.z1, z1: SIDE_DOOR.z1 + JAMB.w }, 0, SIDE_DOOR.h),
];

function guard({ from, x, foot, heading }: Escalator): Space[] {
  const base = from * MALL.storey;
  const steps = Math.ceil(ESCALATOR_RUN / STRIDE);
  return Array.from({ length: steps }, (_, i) => [(ESCALATOR_RUN * i) / steps, (ESCALATOR_RUN * (i + 1)) / steps] as const).flatMap(([start, end]) => {
    const [a, b] = [foot + heading * start, foot + heading * end];
    const z = { z0: Math.min(a, b), z1: Math.max(a, b) };
    const [low, high] = [base + climbAlong(start), base + climbAlong(end)];
    const [inner, outer] = [ESCALATOR.tread / 2, ESCALATOR.width / 2];
    return [
      stand({ x0: x - inner, x1: x + inner, ...z }, low - UNDERSIDE, low - BELOW_THE_TREAD),
      stand({ x0: x - outer, x1: x - inner, ...z }, low - UNDERSIDE, high + HANDRAIL),
      stand({ x0: x + inner, x1: x + outer, ...z }, low - UNDERSIDE, high + HANDRAIL),
    ];
  });
}

function fence(): Space[] {
  return LEVELS.flatMap((level) => {
    const y = level * MALL.storey;
    return [
      ...railsAt(level).map(({ from, to }) => stand({ x0: Math.min(from[0], to[0]) - RAIL, x1: Math.max(from[0], to[0]) + RAIL, z0: Math.min(from[1], to[1]) - RAIL, z1: Math.max(from[1], to[1]) + RAIL }, y, y + RAILING)),
      ...troughsAt(level).map(({ x, z, isAlongX }) => {
        const [wide, deep] = isAlongX ? [TROUGH.long, TROUGH.deep] : [TROUGH.deep, TROUGH.long];
        return stand({ x0: x - wide, x1: x + wide, z0: z - deep, z1: z + deep }, y, y + TROUGH.high);
      }),
      ...COLUMNS.map(([x, z]) => stand(around(x, z, COLUMN), y, y + ROOM_HEIGHT)),
    ];
  });
}

function shaft(): Space[] {
  const { x0, x1, z0, z1 } = LIFT.car;
  const top = DECK + LIFT.height;
  return [
    stand({ x0: x0 - SHAFT, x1: x0, z0: z0 - SHAFT, z1: z1 + SHAFT }, 0, top),
    stand({ x0: x1, x1: x1 + SHAFT, z0: z0 - SHAFT, z1: z1 + SHAFT }, 0, top),
    stand({ x0, x1, z0: z1, z1: z1 + SHAFT }, 0, top),
  ];
}

export const MALL_ENCLOSURE: Enclosure = {
  front: INSIDE.z1,
  walls: [
    ...SHELL,
    ...UNITS.map(({ quad, level }) => stand(quad, level * MALL.storey, level * MALL.storey + ROOM_HEIGHT)),
    ...fence(),
    ...ESCALATORS.flatMap(guard),
    ...shaft(),
    ...Array.from({ length: POST.count }, (_, i) => stand(around(...postAt(i), 0.08), 0, POST.top)),
    stand({ x0: -0.33, x1: 0.33, z0: BRIDGE.z0, z1: BRIDGE.z0 + 0.6 }, 2 * MALL.storey, 2 * MALL.storey + RAILING),
  ],
  doors: [across(ENTRANCE.x0, ENTRANCE.x1, 0, ENTRANCE.h), beside(SIDE_DOOR.z0, SIDE_DOOR.z1, 0, SIDE_DOOR.h)],
  blinds: [],
  entrances: [(ENTRANCE.x0 + ENTRANCE.x1) / 2],
};
