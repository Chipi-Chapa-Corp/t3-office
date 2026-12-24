import type { OfficeLayout } from "@t3-office/protocol";
import { GROUND_ORDER } from "../render/drawOrder.ts";
import type { CityPlan } from "./cityPlan.ts";
import type { Garden } from "./gardener.ts";
import { planGarden } from "./gardenPlan.ts";
import { OfficePlan } from "./officePlan.ts";
import { sweepPetals } from "./petals.ts";
import { type Footprint, planPlace } from "./place.ts";
import { type Fitting, furnishShop, postOf } from "./shopFittings.ts";
import { collideOutdoors, type OutdoorSolids } from "./solids.ts";
import { planTraffic, type Rehearse, rehearseTraffic, type TrafficPlan } from "./streets/trafficPlan.ts";
import { type PackedSurface, SurfaceBuilder } from "./surfaceBuilder.ts";

export interface Blueprint {
  readonly outline: string;
  readonly city: CityPlan;
  readonly traffic: TrafficPlan;
  readonly fittings: readonly (readonly Fitting[])[];
  readonly garden: Garden;
  readonly solids: OutdoorSolids;
  readonly ground: readonly PackedSurface[];
}

export function outlineOf({ hallwayRect, newRoomDoor, rooms, janitorRoom, quarters }: OfficeLayout, { width, depth, centerX, centerZ }: Footprint): string {
  return JSON.stringify([[width, depth, centerX, centerZ], quarters, hallwayRect, newRoomDoor.rect, janitorRoom?.rect, ...rooms.map(({ rect }) => rect)]);
}

export function drawBlueprint(layout: OfficeLayout, footprint: Footprint): Blueprint {
  const [ground, yard] = [new SurfaceBuilder(GROUND_ORDER), new SurfaceBuilder(GROUND_ORDER)];
  const place = planPlace(layout, footprint, ground);
  const planted = planGarden(new OfficePlan(layout), place, yard);
  const petals = sweepPetals([...place.plan.placements, ...planted.placements], (x, z) => place.sampleGroundY(x, z));
  const garden = { ...planted, placements: [...planted.placements, ...petals] };
  const { list, halls } = place.shops;
  const fittings = list.map(furnishShop);
  const posts = list.map((shop, i) => postOf(shop, fittings[i]!));
  return {
    outline: outlineOf(layout, footprint),
    city: place.plan,
    traffic: planTraffic(place.plan.streets),
    fittings,
    garden,
    solids: collideOutdoors(place.plan, garden, { list, halls, fittings, posts }),
    ground: [ground.pack(), yard.pack()],
  };
}

export interface Drafting {
  readonly draw: typeof drawBlueprint;
  readonly rehearse: Rehearse;
}

export const DRAFTING: Drafting = { draw: drawBlueprint, rehearse: (streets, deliver) => deliver(rehearseTraffic(streets)) };
