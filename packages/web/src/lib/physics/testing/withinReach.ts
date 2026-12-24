import type { OfficeLayout } from "@t3-office/protocol";
import { BenchStore } from "../../benchStore.ts";
import { toWorldX, toWorldZ } from "../../office3dBuilder.ts";
import { Shelves } from "../../things/goods.ts";
import { homeSpot } from "../../things/homes.ts";
import { stockDesks } from "../../things/racks.ts";
import { SIGHT_REACH } from "../../things/thingHands.ts";
import type { FoundThing } from "../../things/thingStage.ts";
import { Usables } from "../../things/usables.ts";
import { SAME_STOREY } from "../../world/floors.ts";
import type { KitBatch } from "../../world/kitBatch.ts";
import type { Kit } from "../../world/kitMesh.ts";
import { BLOCK_Y } from "../../world/levels.ts";
import type { Neighbourhood } from "../../world/neighbourhood.ts";
import { findZones, furnishOffice } from "../../world/officePlan.ts";
import { inQuad } from "../../world/plan.ts";
import type { Spot } from "./walkEverywhere.ts";

const UNDRAWN = { darken: () => undefined, leaveOut: () => undefined } as unknown as KitBatch;
const HALF_A_STEP = 0.2;
const REACHED = SIGHT_REACH + HALF_A_STEP;
const nobodyHas = () => false;

export function findOutOfReach(spots: readonly Spot[], layout: OfficeLayout, town: Neighbourhood, kit: Kit): string[] {
  const { open, plan: { walkable } } = town;
  const indoors = furnishOffice(town.office, findZones(town.office, []), []).placements;
  const outdoors = open.all.flatMap(({ placements }) => placements).filter(({ x, z }) => inQuad(walkable, x, z));
  const uses = new Usables(new BenchStore(() => undefined, () => 0), () => undefined, () => undefined);
  const roomAt = (x: number, z: number) => open.shops.premisesAt(x, z, BLOCK_Y);
  const fittings = open.shops.all.flatMap((shops) => shops.fittings.flat()).map(({ placement }) => placement);
  for (const [group, pieces] of [["office", indoors], ["town", outdoors], ["shops", fittings]] as const) uses.attach(group, pieces, UNDRAWN, (piece, x, z) => roomAt(x, z) === roomAt(piece.x, piece.z));
  const shelves = new Shelves(kit, roomAt);
  const stocked = [...indoors, ...outdoors, ...fittings];
  shelves.add(stocked, UNDRAWN);
  const homes = [...open.things, ...stockDesks(layout)].map((home): Pick<FoundThing, "id" | "spot"> => ({ id: home.id, spot: homeSpot(home) }));
  const around = (x: number, z: number) => [
    ...[...uses.near(x, z), ...homes].filter(({ spot: { at } }) => Math.hypot(at[0] - x, at[2] - z) < REACHED),
    ...shelves.around(x, z, REACHED, nobodyHas),
  ];
  const missing = new Map([...stocked.flatMap(({ x, z }) => around(x, z)), ...homes].map(({ id, spot }) => [id, spot.at]));
  for (const { x, y, floorY } of spots) {
    for (const { id, spot } of around(toWorldX(x), toWorldZ(y))) if (Math.abs(spot.at[1] - floorY) < SAME_STOREY) missing.delete(id);
  }
  const standing = spots.map(({ x, y }) => ({ x: toWorldX(x), z: toWorldZ(y) }));
  const awayFrom = ([x, , z]: readonly [number, number, number]) => standing.reduce((least, spot) => (roomAt(spot.x, spot.z) === roomAt(x, z) ? Math.min(least, Math.hypot(spot.x - x, spot.z - z)) : least), Infinity);
  return [...missing].map(([id, at]) => `${id} at ${at.map((part) => part.toFixed(1)).join(", ")}, ${awayFrom(at).toFixed(2)} m from where one can stand`);
}
