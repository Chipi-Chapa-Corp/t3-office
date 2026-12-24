import { distanceToCollider, type OfficeLayout, WORLD_SCALE } from "@t3-office/protocol";
import { BenchStore } from "../../benchStore.ts";
import { ColliderField } from "../../colliderField.ts";
import { toWorldX, toWorldZ } from "../../office3dBuilder.ts";
import { PLAYER_COLLISION_RADIUS } from "../../playerMotion.ts";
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
import { findZones, furnishOffice } from "../../world/officePlan.ts";
import { inQuad } from "../../world/plan.ts";
import type { VisibleWorld } from "./visibleWorld.ts";
import type { Spot } from "./walkEverywhere.ts";

const UNDRAWN = { darken: () => undefined, leaveOut: () => undefined } as unknown as KitBatch;
const nobodyHas = () => false;
const FINE_STEP = 0.1 / WORLD_SCALE;
const AROUND = 3 / WORLD_SCALE;

function* squeezeIn(spots: readonly Spot[], field: ColliderField, goals: readonly FoundThing[]): Generator<Spot> {
  const cellOf = (x: number, y: number) => `${Math.round(x / AROUND)}:${Math.round(y / AROUND)}`;
  const wanted = new Set(goals.flatMap(({ spot: { at } }) => [-1, 0, 1].flatMap((across) => [-1, 0, 1].map((along) => cellOf(at[0] / WORLD_SCALE + across * AROUND, at[2] / WORLD_SCALE + along * AROUND)))));
  const queue = spots.filter(({ x, y }) => wanted.has(cellOf(x, y)));
  const seen = new Set<string>();
  for (const { x, y, floorY } of queue) {
    for (const [across, along] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const [column, row] = [Math.round(x / FINE_STEP) + across, Math.round(y / FINE_STEP) + along];
      const to = { x: column * FINE_STEP, y: row * FINE_STEP, floorY };
      if (seen.has(`${column}:${row}`) || !wanted.has(cellOf(to.x, to.y))) continue;
      seen.add(`${column}:${row}`);
      if (field.around(to.x, to.y).some((collider) => distanceToCollider(collider, to.x, to.y) < PLAYER_COLLISION_RADIUS)) continue;
      queue.push(to);
      yield to;
    }
  }
}

export function findOutOfReach(spots: readonly Spot[], layout: OfficeLayout, { exterior: town, colliders }: VisibleWorld, kit: Kit): string[] {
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
  const reachFrom = (standing: Iterable<Spot>) => {
    for (const spot of standing) for (const thing of around(toWorldX(spot.x), toWorldZ(spot.y))) {
      if (gapTo(thing, spot.x, spot.y) < Infinity && Math.abs(thing.spot.at[1] - spot.floorY) < SAME_STOREY) missing.delete(thing.id);
    }
  };
  reachFrom(spots);
  const squeezed = [...squeezeIn(spots, new ColliderField(colliders), [...missing.values()])];
  reachFrom(squeezed);
  const standing = [...spots, ...squeezed];
  return [...missing.values()].map(({ id, spot: { at } }) => {
    const away = standing.reduce((least, { x, y }) => Math.min(least, Math.hypot(x * WORLD_SCALE - at[0], y * WORLD_SCALE - at[2])), Infinity);
    return `${id} at ${at.map((part) => part.toFixed(1)).join(", ")}, ${away.toFixed(1)} m from the nearest place to stand`;
  });
}
