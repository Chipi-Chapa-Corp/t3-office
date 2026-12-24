import type { OfficeLayout, QuarterName } from "@t3-office/protocol";
import { GROUND_ORDER } from "../../render/drawOrder.ts";
import { type RaisedBlock, raiseBuildings } from "../architecture.ts";
import { type CityFrame, drawLines, finishPlan, groundOf, layMeadows, type QuarterPlan, raiseHills } from "../cityPlan.ts";
import type { PackedKit } from "../kitFormat.ts";
import { BUILDING_LIFT, GROUND_Y } from "../levels.ts";
import { type Footprint, frameCity } from "../place.ts";
import { type GroundPainter, type Placement, UNPAINTED } from "../plan.ts";
import { packProps, type Recipes } from "../propPack.ts";
import { layRoads, putShelters } from "../roads.ts";
import { type Fitting, furnishShop, postOf } from "../shopFittings.ts";
import { ShopRooms } from "../shopRooms.ts";
import { collideGrounds, collideProps, type OutdoorSolids } from "../solids.ts";
import type { Way } from "../streets/ways.ts";
import { type PackedSurface, SurfaceBuilder } from "../surfaceBuilder.ts";
import { THEME } from "../theme.ts";
import { TownPlan } from "../townPlan.ts";
import { MILE_PROPS } from "./mileProps.ts";
import { layTheMile } from "./theMile.ts";

const BEYOND = 200;

interface QuarterRecipe {
  readonly lay: (town: TownPlan, ways: readonly Way[]) => void;
  readonly props: Recipes;
}

const QUARTERS: Readonly<Record<QuarterName, QuarterRecipe>> = { "the-mile": { lay: layTheMile, props: MILE_PROPS } };

export interface QuarterBlueprint {
  readonly plan: QuarterPlan;
  readonly fittings: readonly (readonly Fitting[])[];
  readonly solids: OutdoorSolids;
  readonly ground: PackedSurface;
  readonly walls: readonly RaisedBlock[];
  readonly own: { readonly kit: PackedKit; readonly placements: readonly Placement[] };
}

export function planQuarter(name: QuarterName, frame: CityFrame, surfaces: GroundPainter): QuarterPlan {
  const lines = drawLines(frame);
  const { ways, heightOn } = layRoads(lines, frame.hallZ, frame.skatepark.z0, UNPAINTED);
  const heightAt = raiseHills(lines);
  const town = new TownPlan(lines, surfaces, { heightOn }, heightAt);
  layMeadows(surfaces, lines, heightAt, lines.southEnd, lines.southEnd + BEYOND);
  surfaces.rect({ ...groundOf(name, lines), z1: lines.southEnd }, GROUND_Y, "lawn", THEME.lawn);
  QUARTERS[name].lay(town, ways);
  putShelters(town, frame.skatepark.z0, (z) => z > lines.roadEnd);
  const plan = finishPlan(town);
  return { ...plan, placements: [...plan.placements, ...town.parked] };
}

export function drawQuarter(name: QuarterName, layout: OfficeLayout, footprint: Footprint): QuarterBlueprint {
  const ground = new SurfaceBuilder(GROUND_ORDER);
  const frame = frameCity(layout, footprint);
  const { placements, ...plan } = planQuarter(name, frame, ground);
  const { kit, solids } = packProps(QUARTERS[name].props);
  const [own, common] = [true, false].map((isOwn) => placements.filter(({ asset }) => asset in solids === isOwn)) as [Placement[], Placement[]];
  const { list, halls } = new ShopRooms(plan.buildings);
  const fittings = list.map(furnishShop);
  const posts = list.map((shop, i) => postOf(shop, fittings[i]!));
  return {
    plan: { ...plan, placements: common },
    fittings,
    solids: collideGrounds([groundOf(name, drawLines(frame))], common, plan.buildings, { list, halls, fittings, posts }, collideProps(own, solids), null),
    ground: ground.pack(),
    walls: raiseBuildings(plan.buildings, GROUND_Y + BUILDING_LIFT),
    own: { kit, placements: own },
  };
}
