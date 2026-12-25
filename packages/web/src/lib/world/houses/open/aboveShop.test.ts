import { WORLD_SCALE } from "@t3-office/protocol";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { ColliderField } from "../../../colliderField.ts";
import { resolveCircleCollisions } from "../../../collisions.ts";
import { createMap } from "../../../physics/testing/officeMap.ts";
import { stubBrowser } from "../../../physics/testing/realModels.ts";
import { PLAYER_COLLISION_RADIUS } from "../../../playerMotion.ts";
import { BLOCK_Y } from "../../levels.ts";
import type { Neighbourhood } from "../../neighbourhood.ts";
import { toWorldSpot } from "../../plan.ts";
import { drawTown, walkInto } from "../../testing/openTown.ts";
import type { OpenHouse } from "./openHouses.ts";

let place: Neighbourhood;
let house: OpenHouse;

beforeAll(async () => {
  stubBrowser();
  place = drawTown({ ...createMap(4, 7), quarters: ["the-mile"] as const });
  await walkInto(place, place.quarters[0]!);
  house = place.open.houses.list.find(({ building }) => building.address === "second_hand")!;
}, 60_000);
afterAll(() => vi.unstubAllGlobals());

function pushedAside(across: number, outs: readonly number[], rise: number): number {
  const walls = new ColliderField(place.open.colliders);
  return Math.max(...outs.map((out) => {
    const spot = toWorldSpot(house.building, across, out);
    const [x, y] = [spot.x / WORLD_SCALE, spot.z / WORLD_SCALE];
    const free = resolveCircleCollisions(x, y, PLAYER_COLLISION_RADIUS, walls.around(x, y), rise);
    return Math.hypot(free.x - x, free.y - y) * WORLD_SCALE;
  }));
}

describe("a house above a shop", () => {
  it("is a shop on the street and a home upstairs", () => {
    const { x, z } = toWorldSpot(house.building, 0, -4);
    const first = BLOCK_Y + house.plan.storeys[1]!.y;
    expect(place.roomAt(x, z)).toBe(place.open.shops.premisesAt(x, z, BLOCK_Y));
    expect(place.roomAt(x, z)).not.toBeNull();
    expect(place.roomAt(x, z, first)!.y).toBeCloseTo(first);
    expect(place.coverAt(x, z, first)).not.toBeNull();
  });

  it("has two doors, and neither is walled up by the other", () => {
    const { building, plan } = house;
    const shop = place.open.shops.all.flatMap(({ list }) => list).find((each) => each.building === building)!;
    const along = [0.7, 0.4, 0.1, -0.2, -0.5];
    expect(pushedAside(shop.doorX, along, 0.05)).toBeLessThan(0.01);
    expect(pushedAside(plan.stair.entry.x, along.map((out) => -building.d - out), plan.storeys[1]!.y)).toBeLessThan(0.01);
    expect(pushedAside(plan.stair.entry.x, [-building.d], 0.05)).toBeGreaterThan(0.1);
  });
});
