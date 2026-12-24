import { QUARTER_GROUNDS, type QuarterName } from "@t3-office/protocol";
import type { Cellar } from "./cellar/cellarPlan.ts";
import type { ThingHome } from "../things/thing.ts";
import type { PickupRoad } from "../vehicleRide.ts";
import { layGardenQuarter } from "./gardenQuarter.ts";
import { layTownEasterEggs } from "./easterEggPlan.ts";
import { GROUND_Y, LANE_Y, WALK_WIDTH } from "./levels.ts";
import { layMarketSquare } from "./marketSquare.ts";
import { layOldTown } from "./oldTown.ts";
import { layOutskirts } from "./outskirts.ts";
import { type Building, type Glow, type GroundPainter, type Placement, type Quad, UNPAINTED } from "./plan.ts";
import { closeRoads, layRoads, lineRoads, type RoadGate } from "./roads.ts";
import { findRoadEnd } from "./quarters/quarterStreets.ts";
import { isInShopsWay } from "./shopPlan.ts";
import { laySkateQuarter } from "./skateQuarter.ts";
import type { StreetPlan } from "./streets/streets.ts";
import { paveWays } from "./streets/ways.ts";
import { THEME } from "./theme.ts";
import { levelAt, type ParkedCar, type Relief, type Spot, TownPlan, type TownLines } from "./townPlan.ts";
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
  readonly quarters: readonly QuarterName[];
}

export interface QuarterPlan extends Pick<Relief, "blocks" | "bands" | "paved" | "climbs"> {
  readonly placements: readonly Placement[];
  readonly things: readonly ThingHome[];
  readonly buildings: readonly Building[];
  readonly glows: readonly Glow[];
}

export interface CityPlan extends QuarterPlan {
  readonly garden: Quad;
  readonly lawns: readonly Quad[];
  readonly raised: readonly Quad[];
  readonly roads: readonly Quad[];
  readonly paths: readonly { readonly points: readonly Spot[]; readonly width: number }[];
  readonly streets: StreetPlan;
  readonly gates: readonly RoadGate[];
  readonly parked: readonly ParkedCar[];
  readonly pickupRoad: PickupRoad;
  readonly walkable: Quad;
  readonly quarters: readonly { readonly name: QuarterName; readonly ground: Quad }[];
  readonly cellar: Cellar;
}

export function groundOf(name: QuarterName, { wi, so }: Pick<TownLines, "wi" | "so">): Quad {
  const { west, east, north, south } = QUARTER_GROUNDS[name];
  return { x0: wi + west, x1: wi + east, z0: so + north, z1: so + south };
}

export function drawLines({ centerX, centerZ, halfW, halfD, skatepark, walkable, quarters }: CityFrame): TownLines {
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
    roadEnd: findRoadEnd(quarters, so + STREET_REACH, { so }),
    quarters,
  };
}

export function raiseHills({ no, so, cityEnd, eastEnd }: TownLines): (x: number, z: number) => number {
  const hills = cityEnd + HILLS_FROM;
  return (x, z) => {
    const away = Math.max(0, x - hills) * Math.min(1, Math.max(0, Math.max(no - 8 - z, z - so - 8, x - eastEnd + 70)) / 26);
    const swell = Math.min(1, away / 40);
    return GROUND_Y + swell * (2.1 + 1.6 * Math.sin(x * 0.055 + 1) * Math.cos(z * 0.047) + 0.9 * Math.sin((x + z) * 0.09));
  };
}

export function finishPlan({ blocks, bands, paved, climbs, placements, barriers, shops, things, buildings, glows }: TownPlan): QuarterPlan {
  return { blocks, bands, paved, climbs, placements: [...placements.filter(({ x, z }) => !isInShopsWay(shops, x, z)), ...barriers], things, buildings, glows: [...glows, ...buildings.flatMap(glowUplights)] };
}

function spare(meadow: Quad, plot: Quad): Quad[] {
  const [z0, z1] = [Math.max(meadow.z0, plot.z0), Math.min(meadow.z1, plot.z1)];
  const around = [{ ...meadow, z1: plot.z0 }, { ...meadow, z0: plot.z1 }, { x0: meadow.x0, x1: plot.x0, z0, z1 }, { x0: plot.x1, x1: meadow.x1, z0, z1 }];
  return around.filter((quad) => quad.x1 > quad.x0 && quad.z1 > quad.z0);
}

export function layMeadows(surfaces: GroundPainter, { cityEnd, westEnd, eastEnd }: TownLines, heightAt: (x: number, z: number) => number, z0: number, z1: number, plots: readonly Quad[] = []): void {
  const hills = cityEnd + HILLS_FROM;
  const meadows = plots.reduce((left, plot) => left.flatMap((meadow) => spare(meadow, plot)), [{ x0: westEnd, x1: hills, z0, z1 }]);
  for (const meadow of meadows) surfaces.field(meadow, Infinity, heightAt, "lawn", THEME.lawn);
  surfaces.field({ x0: hills - LAWN_OVERLAP, x1: eastEnd + 40, z0, z1 }, HILL_CELL, heightAt, "lawn", THEME.lawn);
}

export function planCity(frame: CityFrame, surfaces: GroundPainter): CityPlan {
  const { centerZ, halfW, centerX, skatepark, walkable, hallZ } = frame;
  const lines = drawLines(frame);
  const { wi, ni, si, northEnd, southEnd } = lines;
  const heightAt = raiseHills(lines);
  layMeadows(surfaces, lines, heightAt, northEnd, southEnd, frame.quarters.map((name) => groundOf(name, lines)));
  const { roads, ways, driveways, raised, streets, pickupRoad, bayHalf, heightOn } = layRoads(lines, hallZ, skatepark.z0, surfaces);
  paveWays(ways, streets.junctions, [...roads, ...driveways], surfaces);
  for (const driveway of driveways) surfaces.rect(driveway, LANE_Y, "asphalt", THEME.asphalt);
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
    ...finishPlan(town),
    lawns: town.lawns,
    raised,
    roads,
    paths: town.paths,
    streets,
    gates,
    parked: town.parked,
    pickupRoad,
    walkable,
    quarters: frame.quarters.map((name) => ({ name, ground: groundOf(name, lines) })),
    cellar: town.cellar!,
  };
}

export type Survey = (x: number, z: number) => number;

export function surveyCity(frame: CityFrame): (plan: QuarterPlan) => Survey {
  const lines = drawLines(frame);
  const [roads, heightAt] = [layRoads(lines, frame.hallZ, frame.skatepark.z0, UNPAINTED), raiseHills(lines)];
  return ({ paved, blocks, bands, climbs }) => {
    const relief = { roads, heightAt, paved, blocks, bands, climbs };
    return (x, z) => levelAt(relief, x, z);
  };
}
