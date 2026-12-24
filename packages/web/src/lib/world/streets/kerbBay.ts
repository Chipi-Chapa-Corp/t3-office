import { ROAD_Y, WALK_WIDTH, WALK_Y } from "../levels.ts";
import { boxOf, type GroundPainter, inQuad, type Quad } from "../plan.ts";
import { THEME } from "../theme.ts";
import { alongLane, type Bay, type Lane, LANE_WIDTH, spanOf, spotOnLane } from "./streets.ts";

const DEPTH = 1.45;
const TAPER = 3;
const BESIDE_SPOT = 2.6;
const KERB = -LANE_WIDTH / 2;

export interface KerbBay {
  readonly bay: Bay;
  readonly road: Quad;
  readonly holds: (x: number, z: number) => boolean;
}

function quadAround(corners: readonly { readonly x: number; readonly z: number }[]): Quad {
  const [xs, zs] = [corners.map(({ x }) => x), corners.map(({ z }) => z)];
  return { x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs) };
}

export function layKerbBay(lanes: readonly Lane[], index: number, walk: Quad, spots: readonly number[], surfaces: GroundPainter): KerbBay {
  const lane = lanes[index]!;
  const [from, to] = [Math.min(...spots) - BESIDE_SPOT, Math.max(...spots) + BESIDE_SPOT];
  const [start, end] = spanOf(lane, boxOf(walk));
  const spot = (along: number, aside: number): [number, number] => {
    const { x, z } = spotOnLane(lane, along, aside);
    return [x, z];
  };
  const outline = [[start, 0], [from - TAPER, 0], [from, DEPTH], [to, DEPTH], [to + TAPER, 0], [end, 0]] as const;
  surfaces.strip(outline.map(([along]) => spot(along, KERB - WALK_WIDTH)), outline.map(([along, depth]) => spot(along, KERB - depth)), WALK_Y, "pavers", THEME.paving, 0.09);
  const notch = outline.slice(1, -1);
  surfaces.strip(notch.map(([along, depth]) => spot(along, KERB - depth)), notch.map(([along]) => spot(along, KERB)), ROAD_Y, "asphalt", THEME.asphalt);
  const road = quadAround([spotOnLane(lane, from - TAPER, KERB), spotOnLane(lane, to + TAPER, KERB - DEPTH)]);
  return {
    bay: { lane: index, spots, depth: DEPTH },
    road,
    holds: (x, z) => {
      if (!inQuad(road, x, z)) return false;
      const along = alongLane(lane, { x, z });
      const middle = spotOnLane(lane, along, 0);
      const across = Math.hypot(x - middle.x, z - middle.z) + KERB;
      return across < (Math.min(TAPER, along - from + TAPER, to + TAPER - along) / TAPER) * DEPTH;
    },
  };
}
