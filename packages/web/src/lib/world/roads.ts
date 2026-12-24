import { getPickupBayHalfLength, layoutPickupSlots, PICKUP_BAY, type PickupRoad } from "../vehicleRide.ts";
import { BLOCK_Y, FRONT, HIGH_FRONT, ROAD_Y, GROUND_Y, WALK_WIDTH, WALK_Y } from "./levels.ts";
import { MARKET_WIDTH } from "./marketSquare.ts";
import { type Box, boxOf, type GroundPainter, inQuad, type Placement, type Quad } from "./plan.ts";
import { streetsOf } from "./quarters/quarterStreets.ts";
import { layKerbBay } from "./streets/kerbBay.ts";
import { alongLane, type Lane, LANE_WIDTH, layLane, type Phasing, type StreetPlan } from "./streets/streets.ts";
import { boxesOf, crossingsOn, heightOnWays, lanesOf, layWay, ROAD_HALF, type Way } from "./streets/ways.ts";
import { THEME } from "./theme.ts";
import { plotRental } from "./rentalPlot.ts";
import { carveOut, type Spot, type TownPlan, type TownLines } from "./townPlan.ts";
import { TRAM_CRUISE, TRAM_SPEED } from "./vehicles/catalog.ts";

const LANE_INSET = LANE_WIDTH / 2;
const KERB_MITRE = 0.64;
const SLOT_COUNT = 2;
const ZEBRA_STRIPES = 8;
const MARKET_BAY = 27;
const PARK_BAY = [7, 13] as const;
const PARK_STOP = -5.7;
const MARKET_STOP = -12;
const HIGH_STREET_STOPS = { southbound: 18, northbound: 10 } as const;
const BESIDE_DOORS = { before: 0, fromKerb: 1.65 } as const;
const BEHIND_TRAM = { before: 7.2, fromKerb: 0.88 } as const;
const DOORWAY_LAMPS = 7.5;
const SHELTER_BAY = { half: 2.8, from: WALK_WIDTH, to: 2.5 } as const;

export interface RoadGate {
  readonly axis: Phasing;
  readonly at: number;
  readonly from: number;
  readonly to: number;
  readonly bollards: readonly Placement[];
}

export interface Roads {
  readonly roads: readonly Quad[];
  readonly ways: readonly Way[];
  readonly driveways: readonly Quad[];
  readonly raised: readonly Quad[];
  readonly streets: StreetPlan;
  readonly pickupRoad: PickupRoad;
  readonly bayHalf: number;
  heightOn(x: number, z: number): number | null;
}

interface TramStop {
  readonly name: string;
  readonly lane: 0 | 1;
  readonly z: number;
  readonly shelter: { readonly x: number; readonly z: number };
  readonly isSetBack: boolean;
}

function straightLane([fromX, fromZ]: Spot, [toX, toZ]: Spot): Lane {
  return layLane([{ x: fromX, z: fromZ, radius: 0 }, { x: toX, z: toZ, radius: 0 }]);
}

function paveShelter({ lane, shelter: { x, z } }: TramStop): Quad {
  const [inner, outer] = [SHELTER_BAY.from, SHELTER_BAY.to].map((fromKerb) => x + (lane === 0 ? -1 : 1) * (fromKerb - BESIDE_DOORS.fromKerb)) as [number, number];
  return { x0: Math.min(inner, outer), x1: Math.max(inner, outer), z0: z - SHELTER_BAY.half, z1: z + SHELTER_BAY.half };
}

function tramStop({ wo, wi }: TownLines, name: string, lane: 0 | 1, z: number, { before, fromKerb }: typeof BESIDE_DOORS | typeof BEHIND_TRAM): TramStop {
  return {
    name,
    lane,
    z,
    isSetBack: fromKerb > WALK_WIDTH,
    shelter: lane === 0 ? { x: wo - fromKerb, z: z - before } : { x: wi + fromKerb, z: z + before },
  };
}

export function quarterStops(lines: TownLines): readonly TramStop[] {
  return streetsOf(lines.quarters, lines).stops.map(({ name, lane, z }) => tramStop(lines, name, lane, z, BEHIND_TRAM));
}

function tramStops(lines: TownLines, parkZ: number): readonly TramStop[] {
  const { no, so } = lines;
  return [
    tramStop(lines, "the park", 0, parkZ + PARK_STOP, BESIDE_DOORS),
    tramStop(lines, "the High Street", 0, so + HIGH_STREET_STOPS.southbound, BEHIND_TRAM),
    tramStop(lines, "the High Street", 1, so + HIGH_STREET_STOPS.northbound, BEHIND_TRAM),
    tramStop(lines, "the market", 1, no + MARKET_STOP, BESIDE_DOORS),
    ...quarterStops(lines),
  ];
}

export function putShelters(town: TownPlan, parkZ: number, isHere: (z: number) => boolean): void {
  for (const { lane, shelter } of tramStops(town.lines, parkZ)) if (isHere(shelter.z)) town.put("bus_stop", shelter.x, shelter.z, lane === 0 ? Math.PI / 2 : -Math.PI / 2);
}

export function layRoads(lines: TownLines, hallZ: number, parkZ: number, surfaces: GroundPainter): Roads {
  const { wo, wi, no, ni, si, so, cityEnd, westEnd, eastEnd, northEnd, southEnd, roadEnd, quarters } = lines;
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
  const outer = streetsOf(quarters, lines);
  const middle = (wo + wi) / 2;
  const main = layWay([{ x: middle, z: northEnd, radius: 0 }, ...(outer.main.length > 0 ? outer.main : [{ x: middle, z: southEnd, radius: 0 }])], roadEnd - northEnd);
  const others = outer.others.map((corners) => layWay(corners));
  const ways = quarters.length > 0 ? [main, ...others] : [];
  const [bayStart, bayEnd] = [hallZ - bayHalf, hallZ + bayHalf];
  const streets: readonly Quad[] = [
    { x0: wo, x1: wi, z0: northEnd, z1: roadEnd },
    { x0: westEnd, x1: eastEnd, z0: no, z1: ni },
    { x0: westEnd, x1: eastEnd, z0: si, z1: so },
  ];
  const stops = tramStops(lines, parkZ);
  const walks: readonly Quad[] = [
    { x0: wi, x1: eastEnd, z0: ni, z1: ni + WALK_WIDTH },
    { x0: wi, x1: eastEnd, z0: si - WALK_WIDTH, z1: si },
    ...carveOut([{ x0: wi, x1: cityEnd, z0: so, z1: so + WALK_WIDTH }], [plotRental(lines).lane]),
    { x0: westEnd, x1: wo, z0: no - WALK_WIDTH, z1: no },
    { x0: westEnd, x1: wo, z0: so, z1: so + WALK_WIDTH },
    { x0: westEnd, x1: wo, z0: ni, z1: ni + WALK_WIDTH },
    { x0: westEnd, x1: wo, z0: si - WALK_WIDTH, z1: si },
    { x0: wo - WALK_WIDTH, x1: wo, z0: northEnd, z1: no },
    { x0: wi, x1: wi + WALK_WIDTH, z0: northEnd, z1: no },
    { x0: wo - WALK_WIDTH, x1: wo, z0: so, z1: roadEnd },
    { x0: wi, x1: wi + WALK_WIDTH, z0: so, z1: roadEnd },
    ...stops.filter(({ isSetBack }) => isSetBack).map(paveShelter),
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
  const parkWalk: Quad = { x0: wo - WALK_WIDTH, x1: wo, z0: ni, z1: si };
  const marketWalk: Quad = { x0: wi, x1: cityEnd, z0: no - WALK_WIDTH, z1: no };

  const dash = (x0: number, x1: number, z0: number, z1: number) => surfaces.rect({ x0, x1, z0, z1 }, ROAD_Y + 0.008, "flat", 0xf6efdf);
  const crossroads: readonly Spot[] = [[no, ni], [si, so]];
  const lanes: readonly Lane[] = [
    ...lanesOf(main),
    ...crossroads.flatMap(([a, b]): Lane[] => [
      straightLane([westEnd, b - LANE_INSET], [eastEnd, b - LANE_INSET]),
      straightLane([eastEnd, a + LANE_INSET], [westEnd, a + LANE_INSET]),
    ]),
    ...others.flatMap(lanesOf),
  ];
  const market = layKerbBay(lanes, 3, marketWalk, [eastEnd - wi - MARKET_BAY], surfaces);
  const park = layKerbBay(lanes, 0, parkWalk, PARK_BAY.map((z) => parkZ + z - northEnd), surfaces);
  const kerbBays = [market, park];

  const crossings: Box[] = [];
  const zebra = (stripes: Quad, walk: Phasing) => {
    const box = boxOf(stripes);
    crossings.push(walk === "x" ? box : { ...box, rotY: Math.PI / 2, halfW: box.halfD, halfD: box.halfW });
    for (let k = 0; k < ZEBRA_STRIPES; k += 1) {
      const t = 0.35 + k * 0.66;
      if (walk === "x") dash(stripes.x0 + t, stripes.x0 + t + 0.36, stripes.z0, stripes.z1);
      else dash(stripes.x0, stripes.x1, stripes.z0 + t, stripes.z0 + t + 0.36);
    }
  };
  const isClear = (z: number) => crossroads.every(([a, b]) => z < a - 4.2 || z > b + 4.2);
  for (let z = bayStart + bend; z < bayEnd - bend; z += 1.3) dash(wi - 0.05, wi + 0.05, z, z + 0.7);
  for (const z of pickupRoad.slotZ) {
    for (const end of [z - 2.5, z + 2.5]) dash(wi + 0.35, kerbX - 0.2, end - 0.05, end + 0.05);
  }
  for (let z = northEnd; z < roadEnd; z += 3.2) if (isClear(z)) dash(middle - 0.06, middle + 0.06, z, z + 1.5);
  for (const [a, b] of crossroads) {
    for (let x = westEnd; x < eastEnd; x += 3.2) if (x < wo - 4.2 || x > wi + 4.2) dash(x, x + 1.5, (a + b) / 2 - 0.06, (a + b) / 2 + 0.06);
    zebra({ x0: wo, x1: wi, z0: a - 1.75, z1: a - 0.35 }, "x");
    zebra({ x0: wo, x1: wi, z0: b + 0.35, z1: b + 1.75 }, "x");
    zebra({ x0: wo - 1.75, x1: wo - 0.35, z0: a, z1: b }, "z");
    zebra({ x0: wi + 0.35, x1: wi + 1.75, z0: a, z1: b }, "z");
  }
  for (const [x, [a, b]] of [[wi + (WALK_WIDTH + MARKET_WIDTH) / 2, crossroads[0]!], [wi + 47, crossroads[1]!]] as const) zebra({ x0: x - 1.1, x1: x + 1.1, z0: a, z1: b }, "z");
  crossings.push(...ways.flatMap((way) => crossingsOn(way, outer.junctions)));

  const raised = [...walks, parkWalk, marketWalk, ...kerbside];
  const bay: Quad = { x0: wi, x1: kerbX, z0: bayStart, z1: bayEnd };
  const roads = [...streets, bay, ...kerbBays.map(({ road }) => road)];
  return {
    roads,
    ways,
    driveways: outer.driveways,
    raised,
    pickupRoad,
    bayHalf,
    streets: {
      lanes,
      junctions: [...crossroads.map(([z0, z1]) => boxOf({ x0: wo, x1: wi, z0, z1 })), ...outer.junctions],
      crossings,
      roads: [...roads.map(boxOf), ...ways.flatMap(boxesOf)],
      bays: { market: market.bay, park: park.bay },
      tramLine: ways.length > 0 ? { cruise: TRAM_CRUISE, calm: [{ lane: 0, from: 0, to: alongLane(lanes[0]!, { x: wo, z: roadEnd }) }, { lane: 1, from: alongLane(lanes[1]!, { x: wi, z: roadEnd }), to: lanes[1]!.length }] } : { cruise: TRAM_SPEED, calm: [] },
      halts: stops.map(({ name, lane, z, shelter }) => ({ name, lane, shelter, at: alongLane(lanes[lane]!, { x: shelter.x, z }) })).sort((one, other) => one.lane - other.lane || one.at - other.at),
    },
    heightOn(x, z) {
      const isOn = (q: Quad) => inQuad(q, x, z);
      if (kerbBays.some(({ holds }) => holds(x, z))) return ROAD_Y;
      if (outer.driveways.some(isOn)) return BLOCK_Y;
      return kerbHeightAt(x, z) ?? ([...walks, parkWalk, marketWalk].some(isOn) ? WALK_Y : streets.some(isOn) ? ROAD_Y : heightOnWays(ways, x, z));
    },
  };
}

export function closeRoads(town: TownPlan): RoadGate[] {
  const { wo, wi, no, ni, si, so, eastEdge, westStreetWest, northGate, gardenSouth, quarters } = town.lines;
  const close = (axis: Phasing, at: number, from: number, to: number, [near, far]: Spot): RoadGate => {
    const spot = (side: number): Spot => (axis === "x" ? [at, side] : [side, at]);
    const row = [[from, near], [near, far], [far, to]].flatMap(([start, end]) => town.bollards(spot(start!), spot(end!)));
    const isInTraffic = (p: Placement) => p.y === ROAD_Y;
    town.barriers.push(...row.filter((p) => !isInTraffic(p)));
    return { axis, at, from: near, to: far, bollards: row.filter(isInTraffic) };
  };
  return [
    close("z", northGate, wo - FRONT, wi + FRONT + 1.4, [wo, wi]),
    ...(quarters.length > 0
      ? streetsOf(quarters, town.lines).gates.map(({ x, z }) => close("z", z, x - ROAD_HALF - FRONT, x + ROAD_HALF + FRONT, [x - ROAD_HALF, x + ROAD_HALF]))
      : [close("z", gardenSouth, wo - FRONT, wi + FRONT, [wo, wi])]),
    close("x", eastEdge, no - HIGH_FRONT, ni + WALK_WIDTH, [no, ni]),
    close("x", eastEdge, si - WALK_WIDTH, so + FRONT, [si, so]),
    close("x", westStreetWest, no - HIGH_FRONT, ni + FRONT, [no, ni]),
    close("x", westStreetWest, si - FRONT, so + FRONT, [si, so]),
  ];
}

export function lineRoads(town: TownPlan, hallZ: number, bayHalf: number, parkZ: number): void {
  const { wo, wi, no, ni, si, so, cityEnd, westStreetWest, roadEnd } = town.lines;
  for (const [a, b] of [[no, ni], [si, so]] as const) {
    for (const [x, z, rotY] of [[wo - 0.4, a - 0.4, 0], [wi + 0.4, b + 0.4, Math.PI], [wo - 0.4, b + 0.4, Math.PI / 2], [wi + 0.4, a - 0.4, -Math.PI / 2]] as const) town.put("traffic_light", x, z, rotY);
  }
  const verge = (x: number, z: number, i: number, [inwardX, inwardZ]: Spot) => {
    if (i % 2 === 0) town.lamp(x - inwardX * 0.55, z - inwardZ * 0.55, inwardX !== 0 ? Math.PI / 2 : 0);
  };
  for (let i = 0, x = wi + 5; x < cityEnd + 24; i += 1, x += 4.4) {
    verge(x, ni + WALK_WIDTH / 2, i, [0, 1]);
    verge(x + 2, si - WALK_WIDTH / 2, i + 1, [0, -1]);
    if (x >= cityEnd - 2) continue;
    if (i % 2 === 0) {
      if (town.groundAt(x + 2.2, no - 0.35) !== ROAD_Y) town.lamp(x + 2.2, no - 0.35);
      town.lamp(x + 2.2, so + 0.35);
    }
    if (i % 5 === 2) town.put(town.pick(["mailbox", "hydrant"]), x + (i % 2 ? -1.2 : 1.2), no - 0.4);
  }
  for (let x = wo - 7; x > westStreetWest; x -= 8.8) for (const z of [no - 0.35, ni + 0.35, si - 0.35, so + 0.35]) town.lamp(x, z);
  for (let i = 0, z = ni + 4.6; z < si - 4; i += 1, z += 4.4) {
    if (Math.abs(z - hallZ) > bayHalf + 1.8) verge(wi + WALK_WIDTH / 2, z, i, [1, 0]);
    if (i % 2 === 0 && Math.abs(z + 1 - parkZ - PARK_STOP) > DOORWAY_LAMPS && town.groundAt(wo - 0.35, z + 1) !== ROAD_Y) town.lamp(wo - 0.35, z + 1, Math.PI / 2);
  }
  putShelters(town, parkZ, (z) => z < roadEnd);
  town.put("hydrant", wi + 0.5, si - 3.4);
  town.put("mailbox", wi + 1.1, ni + 1.1);
}
