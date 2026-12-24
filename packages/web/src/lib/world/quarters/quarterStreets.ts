import type { QuarterName } from "@t3-office/protocol";
import { WALK_WIDTH } from "../levels.ts";
import type { Box, Quad } from "../plan.ts";
import type { Waypoint } from "../streets/path.ts";
import { ROAD_HALF } from "../streets/ways.ts";

type Corner = readonly [x: number, z: number, radius?: number];
type Place = readonly [x: number, z: number];

export interface QuarterStop {
  readonly name: string;
  readonly lane: 0 | 1;
  readonly z: number;
}

interface QuarterStreets {
  readonly start: number;
  readonly main: readonly Corner[];
  readonly others: readonly (readonly Corner[])[];
  readonly junctions: readonly Place[];
  readonly driveways: readonly Quad[];
  readonly gates: readonly Place[];
  readonly stops: readonly QuarterStop[];
}

const BEYOND = 100;
const MILL_LANE = 43.2;
const TOWN_HALL_STREET = 214.8;
const RING = { north: -115.2, bend: -88, south: -112.8 } as const;
const MAIN_SOUTH = -42.8;
const EAST_LANE = 48.8;

const STREETS: Readonly<Record<QuarterName, QuarterStreets>> = {
  "the-mile": {
    start: MILL_LANE - ROAD_HALF - WALK_WIDTH,
    main: [[-ROAD_HALF, 150, 45], [MAIN_SOUTH, 190, 45], [MAIN_SOUTH, TOWN_HALL_STREET + BEYOND]],
    others: [
      [[RING.north, -ROAD_HALF], [RING.north, 66, 60], [RING.bend, 122, 60], [RING.south, 178, 60], [RING.south, TOWN_HALL_STREET + BEYOND]],
      [[RING.north, MILL_LANE], [EAST_LANE, MILL_LANE, 10], [EAST_LANE, TOWN_HALL_STREET, 10], [RING.south, TOWN_HALL_STREET]],
    ],
    junctions: [[RING.north, -ROAD_HALF], [RING.north, MILL_LANE], [-ROAD_HALF, MILL_LANE], [MAIN_SOUTH, TOWN_HALL_STREET], [RING.south, TOWN_HALL_STREET]],
    driveways: [{ x0: 43, x1: EAST_LANE - ROAD_HALF, z0: 96, z1: 102 }, { x0: 43, x1: EAST_LANE - ROAD_HALF, z0: 60, z1: 66 }, { x0: -106.6, x1: -100, z0: 77, z1: 83 }],
    gates: [[RING.north, 33], [MAIN_SOUTH, 221.4], [RING.south, 221.4]],
    stops: [{ name: "The Mile", lane: 0, z: 64 }, { name: "The Mile", lane: 1, z: 58 }, { name: "Town Hall Square", lane: 0, z: 122 }, { name: "Town Hall Square", lane: 1, z: 116 }],
  },
};

export interface OuterStreets {
  readonly main: readonly Waypoint[];
  readonly others: readonly (readonly Waypoint[])[];
  readonly junctions: readonly Box[];
  readonly driveways: readonly Quad[];
  readonly gates: readonly { readonly x: number; readonly z: number }[];
  readonly stops: readonly QuarterStop[];
}

interface Origin {
  readonly wi: number;
  readonly so: number;
}

export function findRoadEnd(quarters: readonly QuarterName[], townEnd: number, { so }: Pick<Origin, "so">): number {
  return Math.min(townEnd, ...quarters.map((name) => so + STREETS[name].start));
}

export function streetsOf(quarters: readonly QuarterName[], { wi, so }: Origin): OuterStreets {
  const open = quarters.map((name) => STREETS[name]);
  const lay = ([x, z, radius = 0]: Corner): Waypoint => ({ x: wi + x, z: so + z, radius });
  return {
    main: open.flatMap(({ main }) => main.map(lay)),
    others: open.flatMap(({ others }) => others.map((corners) => corners.map(lay))),
    junctions: open.flatMap(({ junctions }) => junctions.map(([x, z]) => ({ x: wi + x, z: so + z, rotY: 0, halfW: ROAD_HALF, halfD: ROAD_HALF }))),
    driveways: open.flatMap(({ driveways }) => driveways.map(({ x0, x1, z0, z1 }) => ({ x0: wi + x0, x1: wi + x1, z0: so + z0, z1: so + z1 }))),
    gates: open.flatMap(({ gates }) => gates.map(([x, z]) => ({ x: wi + x, z: so + z }))),
    stops: open.flatMap(({ stops }) => stops.map((stop) => ({ ...stop, z: so + stop.z }))),
  };
}
