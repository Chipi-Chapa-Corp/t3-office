import type { Cellar } from "./cellar/cellarPlan.ts";
import type { ThingHome } from "../things/thing.ts";
import type { PickupRoad } from "../vehicleRide.ts";
import { layGardenQuarter } from "./gardenQuarter.ts";
import { layTownEasterEggs } from "./easterEggPlan.ts";
import { GROUND_Y, WALK_WIDTH } from "./levels.ts";
import { layMarketSquare } from "./marketSquare.ts";
import { layOldTown } from "./oldTown.ts";
import { layOutskirts } from "./outskirts.ts";
import { type Building, type Glow, type GroundPainter, type Placement, type Quad, UNPAINTED } from "./plan.ts";
import { closeRoads, layRoads, lineRoads, type RoadGate } from "./roads.ts";
import { isInShopsWay } from "./shopPlan.ts";
import { laySkateQuarter } from "./skateQuarter.ts";
import type { StreetPlan } from "./streets/streets.ts";
import { THEME } from "./theme.ts";
import { levelAt, type ParkedCar, type Spot, TownPlan, type TownLines } from "./townPlan.ts";
import { glowUplights } from "./uplights.ts";

export { BOARDS, FILM_TITLE, SIGNS } from "./houseRow.ts";
export { BLOCK_Y, BUILDING_LIFT, GROUND_Y, ROAD_Y, WALK_Y } from "./levels.ts";
export type { RoadGate } from "./roads.ts";

const ROAD_GAP = 9.4;
const ROAD_WIDTH = 5.6;
const STREET_REACH = 128;
const CITY_EAST = 30;
const HILLS_FROM = 6;
const HILL_CELL = 6;
const LAWN_OVERLAP = 5;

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
  readonly climbs: readonly Building[];
  readonly lawns: readonly Quad[];
  readonly raised: readonly Quad[];
  readonly roads: readonly Quad[];
  readonly paths: readonly { readonly points: readonly Spot[]; readonly width: number }[];
  readonly placements: readonly Placement[];
  readonly things: readonly ThingHome[];
  readonly buildings: readonly Building[];
  readonly glows: readonly Glow[];
  readonly streets: StreetPlan;
  readonly gates: readonly RoadGate[];
  readonly parked: readonly ParkedCar[];
  readonly pickupRoad: PickupRoad;
  readonly walkable: Quad;
  readonly cellar: Cellar;
}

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
    northGate: walkable.z0 + 0.5,
    upperNorth: no - 29.5,
    upperSouth: no - 23.1,
    westStreetEast,
    westStreetWest: westStreetEast - 6.4,
    gardenSouth: so + 33,
  };
}

function raiseHills({ no, so, cityEnd, eastEnd }: TownLines): (x: number, z: number) => number {
  const hills = cityEnd + HILLS_FROM;
  return (x, z) => {
    const away = Math.max(0, x - hills) * Math.min(1, Math.max(0, Math.max(no - 8 - z, z - so - 8, x - eastEnd + 70)) / 26);
    const swell = Math.min(1, away / 40);
    return GROUND_Y + swell * (2.1 + 1.6 * Math.sin(x * 0.055 + 1) * Math.cos(z * 0.047) + 0.9 * Math.sin((x + z) * 0.09));
  };
}

export function planCity(frame: CityFrame, surfaces: GroundPainter): CityPlan {
  const { centerZ, halfW, centerX, skatepark, walkable, hallZ } = frame;
  const lines = drawLines(frame);
  const { wi, ni, si, cityEnd, westEnd, eastEnd, northEnd, southEnd } = lines;
  const hills = cityEnd + HILLS_FROM;
  const heightAt = raiseHills(lines);
  const meadow: Quad = { x0: hills - LAWN_OVERLAP, x1: eastEnd + 40, z0: northEnd, z1: southEnd };
  surfaces.field({ ...meadow, x0: westEnd, x1: hills }, Infinity, heightAt, "lawn", THEME.lawn);
  surfaces.field(meadow, HILL_CELL, heightAt, "lawn", THEME.lawn);
  const { roads, raised, streets, pickupRoad, bayHalf, heightOn } = layRoads(lines, hallZ, skatepark.z0, surfaces);
  const town = new TownPlan(lines, surfaces, { heightOn }, heightAt);
  layOldTown(town);
  layMarketSquare(town);
  layTownEasterEggs(town);
  laySkateQuarter(town, skatepark);
  layGardenQuarter(town);
  layOutskirts(town, centerZ);
  lineRoads(town, hallZ, bayHalf, skatepark.z0);
  const gates = closeRoads(town);
  town.fence([lines.eastEdge, ni + WALK_WIDTH], [lines.eastEdge, si - WALK_WIDTH]);

  return {
    garden: { x0: wi + WALK_WIDTH, x1: centerX + halfW + ROAD_GAP - WALK_WIDTH, z0: ni + WALK_WIDTH, z1: si - WALK_WIDTH },
    blocks: town.blocks,
    paved: town.paved,
    climbs: town.climbs,
    lawns: town.lawns,
    raised,
    roads,
    paths: town.paths,
    placements: [...town.placements.filter(({ x, z }) => !isInShopsWay(town.shops, x, z)), ...town.barriers],
    things: town.things,
    buildings: town.buildings,
    glows: [...town.glows, ...town.buildings.flatMap(glowUplights)],
    streets,
    gates,
    parked: town.parked,
    pickupRoad,
    walkable,
    cellar: town.cellar!,
  };
}

export interface GroundSurvey {
  levelAt(x: number, z: number): number;
  isPavedAt(x: number, z: number): boolean;
}

export function surveyCity(frame: CityFrame, { paved, blocks, climbs }: Pick<CityPlan, "paved" | "blocks" | "climbs">): GroundSurvey {
  const lines = drawLines(frame);
  const relief = { roads: layRoads(lines, frame.hallZ, frame.skatepark.z0, UNPAINTED), heightAt: raiseHills(lines), paved, blocks, climbs };
  return {
    levelAt: (x, z) => levelAt(relief, x, z),
    isPavedAt: (x, z) => levelAt(relief, x, z) !== relief.heightAt(x, z),
  };
}
