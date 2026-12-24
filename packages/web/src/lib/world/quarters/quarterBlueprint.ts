import type { OfficeLayout, QuarterName } from "@t3-office/protocol";
import { GROUND_ORDER } from "../../render/drawOrder.ts";
import { type RaisedBlock, raiseBuildings } from "../architecture.ts";
import { type CityFrame, drawLines, finishPlan, groundOf, layMeadows, type QuarterPlan, raiseHills } from "../cityPlan.ts";
import { BUILDING_LIFT, GROUND_Y } from "../levels.ts";
import { type Footprint, frameCity } from "../place.ts";
import { type GroundPainter, UNPAINTED } from "../plan.ts";
import { layRoads, putShelters } from "../roads.ts";
import { type Fitting, furnishShop, postOf } from "../shopFittings.ts";
import { ShopRooms } from "../shopRooms.ts";
import { collideGrounds, type OutdoorSolids } from "../solids.ts";
import type { Way } from "../streets/ways.ts";
import { type PackedSurface, SurfaceBuilder } from "../surfaceBuilder.ts";
import { TownPlan } from "../townPlan.ts";
import { layTheMile } from "./theMile.ts";

const BEYOND = 200;

const QUARTERS: Readonly<Record<QuarterName, (town: TownPlan, ways: readonly Way[]) => void>> = { "the-mile": layTheMile };

export interface QuarterBlueprint {
  readonly plan: QuarterPlan;
  readonly fittings: readonly (readonly Fitting[])[];
  readonly solids: OutdoorSolids;
  readonly ground: PackedSurface;
  readonly walls: readonly RaisedBlock[];
}

export function planQuarter(name: QuarterName, frame: CityFrame, surfaces: GroundPainter): QuarterPlan {
  const lines = drawLines(frame);
  const { ways, heightOn } = layRoads(lines, frame.hallZ, frame.skatepark.z0, UNPAINTED);
  const heightAt = raiseHills(lines);
  const town = new TownPlan(lines, surfaces, { heightOn }, heightAt);
  layMeadows(surfaces, lines, heightAt, lines.southEnd, lines.southEnd + BEYOND);
  QUARTERS[name](town, ways);
  putShelters(town, frame.skatepark.z0, (z) => z > lines.roadEnd);
  const plan = finishPlan(town);
  return { ...plan, placements: [...plan.placements, ...town.parked] };
}

export function drawQuarter(name: QuarterName, layout: OfficeLayout, footprint: Footprint): QuarterBlueprint {
  const ground = new SurfaceBuilder(GROUND_ORDER);
  const frame = frameCity(layout, footprint);
  const plan = planQuarter(name, frame, ground);
  const { list } = new ShopRooms(plan.buildings);
  const fittings = list.map(furnishShop);
  const posts = list.map((shop, i) => postOf(shop, fittings[i]!));
  return {
    plan,
    fittings,
    solids: collideGrounds([groundOf(name, drawLines(frame))], plan.placements, plan.buildings, { list, fittings, posts }, []),
    ground: ground.pack(),
    walls: raiseBuildings(plan.buildings, GROUND_Y + BUILDING_LIFT),
  };
}
