import { getPickupBayHalfLength, layoutPickupSlots, PICKUP_BAY, type PickupRoad } from "../vehicleRide.ts";
import { FRONT, ROAD_Y, GROUND_Y, WALK_WIDTH, WALK_Y } from "./levels.ts";
import { MARKET_WIDTH } from "./marketSquare.ts";
import { type GroundPainter, inQuad, type Placement, type Quad } from "./plan.ts";
import { THEME } from "./theme.ts";
import type { Spot, Town, TownLines } from "./town.ts";

const LANE_INSET = 1.4;
const KERB_MITRE = 0.64;
const SLOT_COUNT = 2;
const ZEBRA_STRIPES = 8;

export interface Lane {
  readonly axis: "x" | "z";
  readonly fixed: number;
  readonly direction: 1 | -1;
  readonly from: number;
  readonly to: number;
  readonly stops: readonly number[];
}

export interface RoadGate {
  readonly axis: Lane["axis"];
  readonly at: number;
  readonly from: number;
  readonly to: number;
  readonly bollards: readonly Placement[];
}

export interface Roads {
  readonly roads: readonly Quad[];
  readonly raised: readonly Quad[];
  readonly lanes: readonly Lane[];
  readonly pickupRoad: PickupRoad;
  readonly bayHalf: number;
  heightOn(x: number, z: number): number | null;
}

export function layRoads(lines: TownLines, hallZ: number, surfaces: GroundPainter): Roads {
  const { wo, wi, no, ni, si, so, cityEnd, westEnd, eastEnd, northEnd, southEnd } = lines;
  const bayHalf = getPickupBayHalfLength(SLOT_COUNT);
  const kerbX = wi + PICKUP_BAY.depth;
  const pickupRoad: PickupRoad = {
    laneX: wi - LANE_INSET,
    kerbX,
    entryZ: southEnd - 2,
    exitZ: northEnd + 2,
    ringSouthZ: so,
    ringNorthZ: no,
    slotZ: layoutPickupSlots(hallZ, SLOT_COUNT),
  };
  const [bayStart, bayEnd] = [hallZ - bayHalf, hallZ + bayHalf];
  const streets: readonly Quad[] = [
    { x0: wo, x1: wi, z0: northEnd, z1: southEnd },
    { x0: westEnd, x1: eastEnd, z0: no, z1: ni },
    { x0: westEnd, x1: eastEnd, z0: si, z1: so },
  ];
  const walks: readonly Quad[] = [
    { x0: wi, x1: eastEnd, z0: ni, z1: ni + WALK_WIDTH },
    { x0: wi, x1: eastEnd, z0: si - WALK_WIDTH, z1: si },
    { x0: wi, x1: cityEnd, z0: no - WALK_WIDTH, z1: no },
    { x0: wi, x1: cityEnd, z0: so, z1: so + WALK_WIDTH },
    { x0: westEnd, x1: wo, z0: no - WALK_WIDTH, z1: no },
    { x0: westEnd, x1: wo, z0: so, z1: so + WALK_WIDTH },
    { x0: westEnd, x1: wo, z0: ni, z1: ni + WALK_WIDTH },
    { x0: westEnd, x1: wo, z0: si - WALK_WIDTH, z1: si },
    { x0: wo - WALK_WIDTH, x1: wo, z0: ni, z1: si },
    { x0: wo - WALK_WIDTH, x1: wo, z0: northEnd, z1: no },
    { x0: wi, x1: wi + WALK_WIDTH, z0: northEnd, z1: no },
    { x0: wo - WALK_WIDTH, x1: wo, z0: so, z1: southEnd },
    { x0: wi, x1: wi + WALK_WIDTH, z0: so, z1: southEnd },
  ];
  const kerbside: readonly Quad[] = [
    { x0: wi, x1: wi + WALK_WIDTH, z0: ni, z1: bayStart },
    { x0: wi, x1: wi + WALK_WIDTH, z0: bayEnd, z1: si },
    { x0: kerbX, x1: kerbX + WALK_WIDTH, z0: bayStart, z1: bayEnd },
  ];
  const kerbHeightAt = (x: number, z: number): number | null => {
    if (x < wi || x > kerbX + WALK_WIDTH || z < ni + WALK_WIDTH || z > si - WALK_WIDTH) return null;
    const edgeAt = (pad: number) => wi + Math.max(0, Math.min(PICKUP_BAY.depth, z - bayStart + pad, bayEnd - z + pad));
    if (x < edgeAt(0)) return ROAD_Y;
    return x < edgeAt(KERB_MITRE) + WALK_WIDTH ? WALK_Y : GROUND_Y;
  };

  for (const street of streets) surfaces.rect(street, ROAD_Y, "asphalt", THEME.asphalt);
  const bend = PICKUP_BAY.depth;
  surfaces.strip([[wi, bayStart], [wi, bayStart + bend], [wi, bayEnd - bend], [wi, bayEnd]], [[wi, bayStart], [kerbX, bayStart + bend], [kerbX, bayEnd - bend], [wi, bayEnd]], ROAD_Y, "asphalt", THEME.asphalt);
  surfaces.strip(
    [[wi, ni], [wi, bayStart], [kerbX, bayStart + bend], [kerbX, bayEnd - bend], [wi, bayEnd], [wi, si]],
    [[wi + WALK_WIDTH, ni], [wi + WALK_WIDTH, bayStart - KERB_MITRE], [kerbX + WALK_WIDTH, bayStart + bend - KERB_MITRE], [kerbX + WALK_WIDTH, bayEnd - bend + KERB_MITRE], [wi + WALK_WIDTH, bayEnd + KERB_MITRE], [wi + WALK_WIDTH, si]],
    WALK_Y,
    "pavers",
    THEME.paving,
    0.09,
  );
  for (const walk of walks) surfaces.rect(walk, WALK_Y, "pavers", THEME.paving, 0.09);

  const dash = (x0: number, x1: number, z0: number, z1: number) => surfaces.rect({ x0, x1, z0, z1 }, ROAD_Y + 0.008, "flat", 0xf6efdf);
  const crossings: readonly Spot[] = [[no, ni], [si, so]];
  const isClear = (z: number) => crossings.every(([a, b]) => z < a - 4.2 || z > b + 4.2);
  for (let z = bayStart + bend; z < bayEnd - bend; z += 1.3) dash(wi - 0.05, wi + 0.05, z, z + 0.7);
  for (const z of pickupRoad.slotZ) {
    for (const end of [z - 2.5, z + 2.5]) dash(wi + 0.35, kerbX - 0.2, end - 0.05, end + 0.05);
  }
  for (let z = northEnd; z < southEnd; z += 3.2) if (isClear(z)) dash((wo + wi) / 2 - 0.06, (wo + wi) / 2 + 0.06, z, z + 1.5);
  for (const [a, b] of crossings) {
    for (let x = westEnd; x < eastEnd; x += 3.2) if (x < wo - 4.2 || x > wi + 4.2) dash(x, x + 1.5, (a + b) / 2 - 0.06, (a + b) / 2 + 0.06);
    for (let k = 0; k < ZEBRA_STRIPES; k += 1) {
      const t = 0.35 + k * 0.66;
      dash(wo + t, wo + t + 0.36, a - 1.75, a - 0.35);
      dash(wo + t, wo + t + 0.36, b + 0.35, b + 1.75);
      dash(wo - 1.75, wo - 0.35, a + t, a + t + 0.36);
      dash(wi + 0.35, wi + 1.75, a + t, a + t + 0.36);
    }
  }

  for (const [x, [a, b]] of [[wi + (WALK_WIDTH + MARKET_WIDTH) / 2, crossings[0]!], [wi + 47, crossings[1]!]] as const) {
    for (let z = a + 0.3; z < b - 0.4; z += 0.66) dash(x - 1.1, x + 1.1, z, z + 0.36);
  }

  const raised = [...walks, ...kerbside];
  const bay: Quad = { x0: wi, x1: kerbX, z0: bayStart, z1: bayEnd };
  return {
    roads: [...streets, bay],
    raised,
    pickupRoad,
    bayHalf,
    lanes: [
      { axis: "z", fixed: wo + LANE_INSET, direction: 1, from: northEnd, to: southEnd, stops: [no - 2.4, si - 2.4] },
      { axis: "z", fixed: wi - LANE_INSET, direction: -1, from: southEnd, to: northEnd, stops: [so + 2.4, ni + 2.4] },
      ...crossings.flatMap(([a, b]): Lane[] => [
        { axis: "x", fixed: b - LANE_INSET, direction: 1, from: westEnd, to: eastEnd, stops: [wo - 2.4] },
        { axis: "x", fixed: a + LANE_INSET, direction: -1, from: eastEnd, to: westEnd, stops: [wi + 2.4] },
      ]),
    ],
    heightOn(x, z) {
      const isOn = (q: Quad) => inQuad(q, x, z);
      return kerbHeightAt(x, z) ?? (walks.some(isOn) ? WALK_Y : streets.some(isOn) ? ROAD_Y : null);
    },
  };
}

export function closeRoads(town: Town): RoadGate[] {
  const { wo, wi, no, ni, si, so, eastEdge, westStreetWest, upperNorth, gardenSouth } = town.lines;
  const close = (axis: Lane["axis"], at: number, from: number, to: number, [near, far]: Spot): RoadGate => {
    const spot = (side: number): Spot => (axis === "x" ? [at, side] : [side, at]);
    const row = town.bollards(spot(from), spot(to));
    const isInTraffic = (p: Placement) => p.y === ROAD_Y;
    town.placements.push(...row.filter((p) => !isInTraffic(p)));
    return { axis, at, from: near, to: far, bollards: row.filter(isInTraffic) };
  };
  return [
    close("z", upperNorth, wo - FRONT, wi + FRONT, [wo, wi]),
    close("z", gardenSouth, wo - FRONT, wi + FRONT, [wo, wi]),
    close("x", eastEdge, no - FRONT, ni + WALK_WIDTH, [no, ni]),
    close("x", eastEdge, si - WALK_WIDTH, so + FRONT, [si, so]),
    close("x", westStreetWest, no - FRONT, ni + FRONT, [no, ni]),
    close("x", westStreetWest, si - FRONT, so + FRONT, [si, so]),
  ];
}

export function lineRoads(town: Town, hallZ: number, bayHalf: number, busStopZ: number): void {
  const { wo, wi, no, ni, si, so, cityEnd, westStreetWest } = town.lines;
  for (const [a, b] of [[no, ni], [si, so]] as const) {
    for (const [x, z, rotY] of [[wo - 0.4, a - 0.4, 0], [wi + 0.4, b + 0.4, Math.PI], [wo - 0.4, b + 0.4, Math.PI / 2], [wi + 0.4, a - 0.4, -Math.PI / 2]] as const) town.put("traffic_light", x, z, rotY);
  }
  const verge = (x: number, z: number, i: number, [inwardX, inwardZ]: Spot) => {
    if (i % 2 === 0) town.lamp(x - inwardX * 0.55, z - inwardZ * 0.55, inwardX !== 0 ? Math.PI / 2 : 0);
    else town.put(["oak_a", "maple", "oak_b", "cherry", "birch_gold", "oak_a", "pine_b"][(i >> 1) % 7]!, x + inwardX * 1.35, z + inwardZ * 1.35, i * 1.9, 0.82 + town.rnd() * 0.24);
  };
  for (let i = 0, x = wi + 5; x < cityEnd + 24; i += 1, x += 4.4) {
    verge(x, ni + WALK_WIDTH / 2, i, [0, 1]);
    verge(x + 2, si - WALK_WIDTH / 2, i + 1, [0, -1]);
    if (x >= cityEnd - 2) continue;
    if (i % 2 === 0) {
      town.lamp(x + 2.2, no - 0.35);
      town.lamp(x + 2.2, so + 0.35);
    }
    if (i % 5 === 2) town.put(town.pick(["mailbox", "hydrant"]), x + 1.4, no - 0.4);
  }
  for (let x = wo - 7; x > westStreetWest; x -= 8.8) for (const z of [no - 0.35, ni + 0.35, si - 0.35, so + 0.35]) town.lamp(x, z);
  for (let i = 0, z = ni + 4.6; z < si - 4; i += 1, z += 4.4) {
    if (Math.abs(z - hallZ) > bayHalf + 1.8) verge(wi + WALK_WIDTH / 2, z, i, [1, 0]);
    if (i % 2 === 0 && Math.abs(z + 1 - busStopZ) > 3.4) town.lamp(wo - 0.35, z + 1, Math.PI / 2);
  }
  town.put("bus_stop", wo - WALK_WIDTH / 2 - 0.1, busStopZ, Math.PI / 2);
  town.put("hydrant", wi + 0.5, si - 3.4);
  town.put("mailbox", wi + 1.1, ni + 1.1);
}
