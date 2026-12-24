import type { OfficeLayout } from "@t3-office/protocol";
import { BenchStore } from "../../benchStore.ts";
import { toWorldX, toWorldZ } from "../../office3dBuilder.ts";
import { specOf } from "../../things/catalog.ts";
import { Shelves } from "../../things/goods.ts";
import { homeSpot } from "../../things/homes.ts";
import { stockDesks } from "../../things/racks.ts";
import { collideThing } from "../../things/spots.ts";
import { gapTo, SIGHT_REACH } from "../../things/thingHands.ts";
import type { FoundThing } from "../../things/thingStage.ts";
import { Usables } from "../../things/usables.ts";
import { SAME_STOREY } from "../../world/floors.ts";
import type { KitBatch } from "../../world/kitBatch.ts";
import type { Kit } from "../../world/kitMesh.ts";
import type { Neighbourhood } from "../../world/neighbourhood.ts";
import { findZones, furnishOffice } from "../../world/officePlan.ts";
import { inQuad } from "../../world/plan.ts";
import type { Spot } from "./walkEverywhere.ts";

const UNDRAWN = { darken: () => undefined, leaveOut: () => undefined } as unknown as KitBatch;
const nobodyHas = () => false;

export function findOutOfReach(spots: readonly Spot[], layout: OfficeLayout, town: Neighbourhood, kit: Kit): string[] {
  const { shops, plan, garden } = town;
  const indoors = furnishOffice(town.office, findZones(town.office, []), []).placements;
  const outdoors = [...plan.placements, ...garden.placements].filter(({ x, z }) => inQuad(plan.walkable, x, z));
  const uses = new Usables(new BenchStore(() => undefined, () => 0), () => undefined);
  uses.attach("office", indoors, UNDRAWN);
  uses.attach("town", outdoors, UNDRAWN);
  const roomAt = (x: number, z: number) => shops.roomAt(x, z);
  const shelves = new Shelves(kit, roomAt);
  const stocked = [...indoors, ...outdoors, ...shops.fittings.flat().map(({ placement }) => placement)];
  shelves.add(stocked, UNDRAWN);
  const homes = [...town.things, ...stockDesks(layout)].map((home): FoundThing => {
    const [spec, spot] = [specOf(home.id)!, homeSpot(home)];
    return { id: home.id, spec, spot, colliders: collideThing(spec, spot), isVacant: false };
  });
  const around = (x: number, z: number): FoundThing[] => [
    ...uses.near(x, z, SIGHT_REACH),
    ...shelves.around(x, z, SIGHT_REACH, nobodyHas),
    ...homes.filter(({ spot: { at } }) => Math.hypot(at[0] - x, at[2] - z) < SIGHT_REACH),
  ];
  const missing = new Map(stocked.flatMap(({ x, z }) => around(x, z)).concat(homes).map((thing) => [thing.id, thing]));
  for (const spot of spots) {
    for (const thing of around(toWorldX(spot.x), toWorldZ(spot.y))) {
      if (gapTo(thing, spot.x, spot.y) < Infinity && Math.abs(thing.spot.at[1] - spot.floorY) < SAME_STOREY) missing.delete(thing.id);
    }
  }
  return [...missing.values()].map(({ id, spot: { at } }) => `${id} at ${at.map((part) => part.toFixed(1)).join(", ")}`);
}
