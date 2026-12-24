import { ROAD_Y, WALK_WIDTH, WALK_Y } from "../levels.ts";
import { type Box, type GroundPainter, inQuad, type Quad, toWorldSpot } from "../plan.ts";
import { THEME } from "../theme.ts";
import { nearestOn, pointOn, type Waypoint } from "./path.ts";
import { type Lane, LANE_WIDTH, layLane, parallelLane, spotOnLane } from "./streets.ts";

export const ROAD_HALF = LANE_WIDTH;
const MARKING_Y = ROAD_Y + 0.008;
const MARKING = 0xf6efdf;
const KERB = 0.09;
const LONGEST_CHORD = 1.6;
const CHORD_OVERLAP = 0.1;
const LOOK_STEP = 0.5;
const CLOSE_ENOUGH = 0.01;
const DASH = { every: 3.2, length: 1.5, half: 0.06, beforeJunction: 7 } as const;
const ZEBRA = { fromJunction: 1.05, halfDepth: 0.7, stripes: 8, first: 0.35, every: 0.66, width: 0.36 } as const;

const TOES = 0.06;

type Span = readonly [from: number, to: number];
type IsRoad = (x: number, z: number) => boolean;

export interface Way {
  readonly centre: Lane;
  readonly from: number;
}

export function layWay(corners: readonly Waypoint[], from = 0): Way {
  return { centre: layLane(corners), from };
}

export function lanesOf({ centre }: Way): readonly [Lane, Lane] {
  return [parallelLane(centre, -LANE_WIDTH / 2), parallelLane(layLane(centre.corners.toReversed()), -LANE_WIDTH / 2)];
}

export function awayFrom({ centre, from }: Way, x: number, z: number): number {
  const spot = pointOn(centre, Math.max(from, nearestOn(centre, x, z)));
  return Math.hypot(spot.x - x, spot.z - z);
}

export function heightOnWays(ways: readonly Way[], x: number, z: number): number | null {
  const away = Math.min(Infinity, ...ways.map((way) => awayFrom(way, x, z)));
  return away <= ROAD_HALF ? ROAD_Y : away <= ROAD_HALF + WALK_WIDTH + TOES ? WALK_Y : null;
}

function pointsAlong({ pieces, length }: Lane, [from, to]: Span): number[] {
  const inner = pieces.flatMap((piece, i) => {
    const end = pieces[i + 1]?.from ?? length;
    const chords = piece.bend === 0 ? 1 : Math.ceil((end - piece.from) / LONGEST_CHORD);
    return Array.from({ length: chords }, (_, k) => piece.from + ((end - piece.from) * k) / chords);
  });
  return [from, ...inner.filter((at) => at > from + CLOSE_ENOUGH && at < to - CLOSE_ENOUGH), to];
}

export function boxesOf({ centre, from }: Way): Box[] {
  const points = pointsAlong(centre, [from, centre.length]);
  return points.slice(1).map((to, i) => {
    const { x, z, yaw } = pointOn(centre, (points[i]! + to) / 2);
    return { x, z, rotY: yaw, halfW: ROAD_HALF, halfD: (to - points[i]!) / 2 + CHORD_OVERLAP };
  });
}

function spansBeside({ centre, from }: Way, aside: number, isRoad: IsRoad): Span[] {
  const isFree = (at: number) => {
    const { x, z } = spotOnLane(centre, at, aside);
    return !isRoad(x, z);
  };
  const edge = (free: number, blocked: number): number => {
    if (Math.abs(free - blocked) < CLOSE_ENOUGH) return free;
    const middle = (free + blocked) / 2;
    return isFree(middle) ? edge(middle, blocked) : edge(free, middle);
  };
  const spans: Span[] = [];
  let start = isFree(from) ? from : null;
  for (let at = from; at < centre.length; at += LOOK_STEP) {
    const next = Math.min(centre.length, at + LOOK_STEP);
    if (start === null && isFree(next)) start = edge(next, at);
    else if (start !== null && !isFree(next)) {
      spans.push([start, edge(at, next)]);
      start = null;
    }
  }
  return start === null ? spans : [...spans, [start, centre.length]];
}

function meetsOn(way: Way, junctions: readonly Box[]): number[] {
  return junctions.filter(({ x, z }) => awayFrom(way, x, z) < 1).map(({ x, z }) => nearestOn(way.centre, x, z));
}

export function crossingsOn(way: Way, junctions: readonly Box[]): Box[] {
  const { centre, from } = way;
  return meetsOn(way, junctions).flatMap((at) =>
    [-1, 1]
      .map((side) => at + side * (ROAD_HALF + ZEBRA.fromJunction))
      .filter((spot) => spot > from && spot < centre.length)
      .map((spot) => {
        const { x, z, yaw } = pointOn(centre, spot);
        return { x, z, rotY: yaw, halfW: ROAD_HALF, halfD: ZEBRA.halfDepth };
      }),
  );
}

export function paveWays(ways: readonly Way[], junctions: readonly Box[], townRoads: readonly Quad[], surfaces: GroundPainter): void {
  const strip = ({ centre }: Way, span: Span, low: number, high: number, paint: (near: [number, number][], far: [number, number][]) => void) => {
    const line = (aside: number) =>
      pointsAlong(centre, span).map((at): [number, number] => {
        const { x, z } = spotOnLane(centre, at, aside);
        return [x, z];
      });
    paint(line(low), line(high));
  };
  for (const way of ways) strip(way, [way.from, way.centre.length], -ROAD_HALF, ROAD_HALF, (near, far) => surfaces.strip(near, far, ROAD_Y, "asphalt", THEME.asphalt));
  for (const way of ways) {
    const isRoad: IsRoad = (x, z) => townRoads.some((road) => inQuad(road, x, z)) || ways.some((other) => other !== way && awayFrom(other, x, z) < ROAD_HALF);
    for (const side of [-1, 1]) {
      const [inner, outer] = [side * ROAD_HALF, side * (ROAD_HALF + WALK_WIDTH)];
      for (const span of spansBeside(way, (inner + outer) / 2, isRoad)) {
        strip(way, span, Math.min(inner, outer), Math.max(inner, outer), (near, far) => surfaces.strip(near, far, WALK_Y, "pavers", THEME.paving, KERB));
      }
    }
    const meets = meetsOn(way, junctions);
    for (let at = way.from; at < way.centre.length - DASH.length; at += DASH.every) {
      if (meets.every((junction) => Math.abs(junction - at) > DASH.beforeJunction)) strip(way, [at, at + DASH.length], -DASH.half, DASH.half, (near, far) => surfaces.strip(near, far, MARKING_Y, "flat", MARKING));
    }
  }
  for (const box of ways.flatMap((way) => crossingsOn(way, junctions))) {
    for (let k = 0; k < ZEBRA.stripes; k += 1) {
      const across = ZEBRA.first + k * ZEBRA.every - ROAD_HALF;
      const [near, far] = [across, across + ZEBRA.width].map((x) => [-ZEBRA.halfDepth, ZEBRA.halfDepth].map((out): [number, number] => {
        const spot = toWorldSpot(box, x, out);
        return [spot.x, spot.z];
      })) as [[number, number][], [number, number][]];
      surfaces.strip(near, far, MARKING_Y, "flat", MARKING);
    }
  }
}
