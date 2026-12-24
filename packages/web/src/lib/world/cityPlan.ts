import type { ThingHome } from "../things/thing.ts";
import type { PickupRoad } from "../vehicleRide.ts";
import { layGardenQuarter } from "./gardenQuarter.ts";
import { GROUND_Y, WALK_WIDTH } from "./levels.ts";
import { layMarketSquare } from "./marketSquare.ts";
import { layOldTown } from "./oldTown.ts";
import { layOutskirts } from "./outskirts.ts";
import type { Building, Glow, GroundPainter, Placement, Quad } from "./plan.ts";
import { closeRoads, type Lane, layRoads, lineRoads, type RoadGate } from "./roads.ts";
import { laySkateQuarter } from "./skateQuarter.ts";
import { THEME } from "./theme.ts";
import { type Spot, Town, type TownLines } from "./town.ts";

export { SIGNS } from "./houseRow.ts";
export { BLOCK_Y, BUILDING_LIFT, GROUND_Y, ROAD_Y, WALK_Y } from "./levels.ts";
export type { Lane, RoadGate } from "./roads.ts";

const ROAD_GAP = 9.4;
const ROAD_WIDTH = 5.6;
const STREET_REACH = 128;
const CITY_EAST = 30;
export const CAR_PAINTS = [0xe9605a, 0x6fb3dc, 0xfff6e6, 0x58a89b, 0xf4b24a, 0x4d6aa3, 0xf5a3b4] as const;

export interface CityFrame {
  readonly centerX: number;
  readonly centerZ: number;
  readonly halfW: number;
  readonly halfD: number;
  readonly skatepark: Quad;
  readonly walkable: Quad;
  readonly hallZ: number;
}

export interface CityPlan {
  readonly garden: Quad;
  readonly blocks: readonly Quad[];
  readonly paved: readonly Quad[];
  readonly raised: readonly Quad[];
  readonly roads: readonly Quad[];
  readonly paths: readonly { readonly points: readonly Spot[]; readonly width: number }[];
  readonly placements: readonly Placement[];
  readonly things: readonly ThingHome[];
  readonly buildings: readonly Building[];
  readonly glows: readonly Glow[];
  readonly lanes: readonly Lane[];
  readonly gates: readonly RoadGate[];
  readonly pickupRoad: PickupRoad;
  readonly walkable: Quad;
  surfaceAt(x: number, z: number): number;
}

export const VEHICLES = [
  { asset: "tram", length: 12, speed: 6.6 },
  { asset: "car_hatch", length: 3, speed: 9.4 },
  { asset: "car_taxi", length: 3.4, speed: 10.4 },
  { asset: "car_wagon", length: 3.4, speed: 8.8 },
  { asset: "car_van", length: 3.6, speed: 8.2 },
] as const;

function drawLines({ centerX, centerZ, halfW, halfD, skatepark, walkable }: CityFrame): TownLines {
  const wi = centerX - halfW - ROAD_GAP;
  const wo = wi - ROAD_WIDTH;
  const ni = centerZ - halfD - ROAD_GAP;
  const no = ni - ROAD_WIDTH;
  const si = centerZ + halfD + ROAD_GAP;
  const so = si + ROAD_WIDTH;
  const east = centerX + halfW;
  const squareWest = skatepark.x0 - 1.4;
  const westStreetEast = squareWest - 19.7;
  return {
    wo,
    wi,
    no,
    ni,
    si,
    so,
    cityEnd: east + CITY_EAST,
    eastEdge: walkable.x1 - 0.5,
    westEnd: wo - STREET_REACH,
    eastEnd: east + STREET_REACH,
    northEnd: no - STREET_REACH,
    southEnd: so + STREET_REACH,
    squareWest,
    upperNorth: no - 29.5,
    upperSouth: no - 23.1,
    westStreetEast,
    westStreetWest: westStreetEast - 6.4,
    gardenSouth: so + 33,
  };
}

export function planCity(frame: CityFrame, surfaces: GroundPainter): CityPlan {
  const { centerZ, halfW, centerX, skatepark, walkable, hallZ } = frame;
  const lines = drawLines(frame);
  const { wi, no, ni, si, so, cityEnd, westEnd, eastEnd, northEnd, southEnd } = lines;
  const heightAt = (x: number, z: number): number => {
    const away = Math.max(0, x - (cityEnd + 6)) * Math.min(1, Math.max(0, Math.max(no - 8 - z, z - so - 8, x - eastEnd + 70)) / 26);
    const swell = Math.min(1, away / 40);
    return GROUND_Y + swell * (2.1 + 1.6 * Math.sin(x * 0.055 + 1) * Math.cos(z * 0.047) + 0.9 * Math.sin((x + z) * 0.09));
  };
  surfaces.field({ x0: westEnd, x1: eastEnd + 40, z0: northEnd, z1: southEnd }, 64, heightAt, "lawn", THEME.lawn);
  const { roads, raised, lanes, pickupRoad, bayHalf, heightOn } = layRoads(lines, hallZ, surfaces);
  const town = new Town(lines, surfaces, { heightOn }, heightAt);
  layOldTown(town);
  layMarketSquare(town);
  laySkateQuarter(town, skatepark);
  layGardenQuarter(town);
  layOutskirts(town, centerZ);
  lineRoads(town, hallZ, bayHalf, skatepark.z0 - 5.7);
  const gates = closeRoads(town);
  town.fence([lines.eastEdge, ni + WALK_WIDTH], [lines.eastEdge, si - WALK_WIDTH]);

  return {
    garden: { x0: wi + WALK_WIDTH, x1: centerX + halfW + ROAD_GAP - WALK_WIDTH, z0: ni + WALK_WIDTH, z1: si - WALK_WIDTH },
    blocks: town.blocks,
    paved: town.paved,
    raised,
    roads,
    paths: town.paths,
    placements: town.placements,
    things: town.things,
    buildings: town.buildings,
    glows: town.glows,
    lanes,
    gates,
    pickupRoad,
    walkable,
    surfaceAt: (x, z) => town.groundAt(x, z),
  };
}
