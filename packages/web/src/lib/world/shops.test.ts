import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { distanceToCollider, WORLD_SCALE } from "@t3-office/protocol";
import type { DoorActorProximity } from "../doorSwing.ts";
import { loadModel } from "../modelLoader.ts";
import { buildOfficeWorld3D } from "../office3dBuilder.ts";
import { createMap } from "../physics/testing/officeMap.ts";
import { listModelFiles, stubBrowser } from "../physics/testing/realModels.ts";
import { PLAYER_COLLISION_RADIUS } from "../playerMotion.ts";
import { Neighbourhood } from "./neighbourhood.ts";
import { inQuad, toWorldSpot } from "./plan.ts";
import { DOOR, SHOP, type Shop } from "./shopPlan.ts";
import { Shops } from "./shops.ts";

const layout = createMap(3, 3);
const FRAME = 1 / 60;
const STRIDE = 0.12;
let place: Neighbourhood;
let reachable: readonly Shop[];

beforeAll(async () => {
  stubBrowser();
  await Promise.all(listModelFiles().map((model) => loadModel(model)));
  place = new Neighbourhood(layout, buildOfficeWorld3D(layout).exteriorFootprint);
  reachable = place.shops.list.filter((shop) => inQuad(place.plan.walkable, shop.x, shop.z));
}, 60_000);
afterAll(() => {
  vi.unstubAllGlobals();
});

function walk(shop: Shop, from: readonly [number, number], to: readonly [number, number], seconds: number): { readonly rings: number; readonly shops: Shops } {
  const shops = new Shops([shop.building]);
  const at = (share: number) => toWorldSpot(shop, from[0] + (to[0] - from[0]) * share, from[1] + (to[1] - from[1]) * share);
  const [start, end] = [at(0), at(1)];
  const pace = { vx: (end.x - start.x) / seconds, vz: (end.z - start.z) / seconds };
  let rings = 0;
  for (let time = 0; time < seconds; time += FRAME) {
    const walker: DoorActorProximity = { ...at(time / seconds), ...pace };
    rings += shops.stepDoors([walker], FRAME).length;
  }
  return { rings, shops };
}

describe("a shop", () => {
  it("rings the bell once for a visitor and stays shut for people passing by", () => {
    for (const shop of reachable) {
      expect(walk(shop, [shop.doorX, 4], [shop.doorX, -3], 2).rings).toBe(1);
      expect(walk(shop, [shop.doorX - 5, 1.2], [shop.doorX + 5, 1.2], 2).rings).toBe(0);
    }
  });

  it("shuts the door behind the visitor and rings again for the next one", () => {
    const { shops } = walk(reachable[0]!, [reachable[0]!.doorX, 4], [reachable[0]!.doorX, -3], 2);
    for (let time = 0; time < 3; time += FRAME) expect(shops.stepDoors([], FRAME)).toEqual([]);
    const next = toWorldSpot(reachable[0]!, reachable[0]!.doorX, 0.8);
    expect(shops.stepDoors([{ ...next, vx: 0, vz: 0 }], FRAME)).toHaveLength(1);
  });

  it("leaves a way from the pavement to the far end of the room", () => {
    const body = PLAYER_COLLISION_RADIUS * WORLD_SCALE;
    expect(reachable.length).toBeGreaterThan(12);
    for (const shop of reachable) {
      const reach = shop.building.w + shop.building.d;
      const near = place.colliders.filter(({ x, y }) => Math.hypot(x * WORLD_SCALE - shop.x, y * WORLD_SCALE - shop.z) < reach);
      const isFree = (across: number, out: number) => {
        const { x, z } = toWorldSpot(shop, across, out);
        return near.every((collider) => distanceToCollider(collider, x / WORLD_SCALE, z / WORLD_SCALE) * WORLD_SCALE >= body);
      };
      const seen = new Set<string>();
      const queue = Array.from({ length: 17 }, (_, i): [number, number] => [i - 8, 0]);
      let deepest = 0;
      for (const [column, row] of queue) {
        const [across, out] = [shop.doorX + column * STRIDE, 0.8 - row * STRIDE];
        if (seen.has(`${column}:${row}`) || out > 0.8 || Math.abs(across) > shop.building.w / 2 || !isFree(across, out)) continue;
        seen.add(`${column}:${row}`);
        deepest = Math.min(deepest, out);
        queue.push([column + 1, row], [column - 1, row], [column, row + 1], [column, row - 1]);
      }
      expect(deepest, shop.trade).toBeLessThan(shop.back + 1.3);
    }
  });

  it("has nothing of the street standing inside it", () => {
    const intruders = place.plan.placements.filter(({ x, z }) => place.shops.roomAt(x, z));
    expect(intruders).toEqual([]);
  });

  it("has a floor to stand on in the room and in the doorway, level with what is drawn", () => {
    for (const shop of reachable) {
      const floorAt = (across: number, out: number) => {
        const { x, z } = toWorldSpot(shop, across, out);
        return place.sampleGroundY(x, z);
      };
      expect(floorAt(0, shop.back / 2)).toBe(shop.y);
      expect(floorAt(shop.doorX, SHOP.front / 2)).toBe(shop.y);
      expect(Math.abs(floorAt(shop.doorX, 1) - shop.y)).toBeLessThan(0.1);
      expect(DOOR.w - DOOR.jamb * 2).toBeGreaterThan(PLAYER_COLLISION_RADIUS * WORLD_SCALE * 2);
    }
  });
});
