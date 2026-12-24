import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { distanceToCollider, WORLD_SCALE } from "@t3-office/protocol";
import * as THREE from "three";
import type { DoorActorProximity } from "../doorSwing.ts";
import { GUITAR_MODELS, type GuitarKind, lengthOf } from "../guitar/models.ts";
import { loadModel } from "../modelLoader.ts";
import { buildOfficeWorld3D } from "../office3dBuilder.ts";
import { createMap } from "../physics/testing/officeMap.ts";
import { MODELS, stubBrowser } from "../physics/testing/realModels.ts";
import { PLAYER_COLLISION_RADIUS } from "../playerMotion.ts";
import { homeSpot } from "../things/homes.ts";
import { matrixOf } from "../things/spots.ts";
import { SPECIES } from "./gardenPlanting.ts";
import { Neighbourhood } from "./neighbourhood.ts";
import { inQuad, toLocalSpot, toWorldSpot } from "./plan.ts";
import { DOOR, SHOP, type Shop } from "./shopPlan.ts";
import { furnishShop } from "./shopFittings.ts";
import { Shops } from "./shops.ts";
import { collideProps } from "./solids.ts";
import { venueOf } from "../venues/index.ts";

const layout = createMap(3, 3);
const FRAME = 1 / 60;
const STRIDE = 0.12;
let place: Neighbourhood;
let reachable: readonly Shop[];

beforeAll(async () => {
  stubBrowser();
  await Promise.all(MODELS.map((model) => loadModel(model)));
  place = new Neighbourhood(layout, buildOfficeWorld3D(layout).exteriorFootprint);
  reachable = place.shops.list.filter((shop) => inQuad(place.plan.walkable, shop.x, shop.z));
}, 60_000);
afterAll(() => {
  vi.unstubAllGlobals();
});

function walk(shop: Shop, from: readonly [number, number], to: readonly [number, number], seconds: number): { readonly rings: number; readonly shops: Shops } {
  const shops = new Shops([shop.building], [furnishShop(shop)]);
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
  it("rings the bell once for a visitor, and stays shut for people passing by and while its room is not there yet", () => {
    for (const shop of reachable) {
      expect(walk(shop, [shop.doorX, 4], [shop.doorX, -3], 2).rings).toBe(venueOf(shop.trade) ? 0 : 1);
      expect(walk(shop, [shop.doorX - 5, 1.2], [shop.doorX + 5, 1.2], 2).rings).toBe(0);
    }
  });

  it("shuts the door behind the visitor and rings again for the next one", () => {
    const open = reachable.find(({ trade }) => !venueOf(trade))!;
    const { shops } = walk(open, [open.doorX, 4], [open.doorX, -3], 2);
    for (let time = 0; time < 3; time += FRAME) expect(shops.stepDoors([], FRAME)).toEqual([]);
    const next = toWorldSpot(open, open.doorX, 0.8);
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

  it("has room for the shopkeeper between the counter and the shelves", () => {
    for (const [i, shop] of place.shops.list.entries()) {
      const post = place.shops.posts[i];
      if (!post) continue;
      const { x, z } = post;
      const own = collideProps(place.shops.fittings[i]!.map(({ placement }) => placement));
      const gaps = own.map((collider) => distanceToCollider(collider, x / WORLD_SCALE, z / WORLD_SCALE) * WORLD_SCALE);
      expect(place.shops.roomAt(x, z), shop.trade).toBe(shop);
      expect(Math.min(...gaps), shop.trade).toBeGreaterThan(0.16);
    }
  });

  it("is seen through its window from the pavement, the closer the better, and not from behind the house", () => {
    for (const shop of place.shops.list) {
      const seenFrom = (out: number, y = shop.y) => {
        const { x, z } = toWorldSpot(shop, 0, out);
        return place.shops.windowAt(x, z, y);
      };
      expect(seenFrom(1)?.shop, shop.trade).toBe(shop);
      expect(seenFrom(1)!.closeness).toBeGreaterThan(seenFrom(3)!.closeness);
      expect(seenFrom(shop.back - 1)?.shop).not.toBe(shop);
      expect(seenFrom(20)?.shop).not.toBe(shop);
      expect(seenFrom(1, shop.y - 3)).toBeNull();
    }
  });

  it("has nothing of the street standing inside it", () => {
    const intruders = place.plan.placements.filter(({ x, z }) => place.shops.roomAt(x, z));
    expect(intruders).toEqual([]);
  });

  it("has no tree growing through its walls", () => {
    const crowns = new Map<string, number>(Object.values(SPECIES).map(({ asset, r }) => [asset, r]));
    const intruders = place.plan.placements.flatMap(({ asset, x, z, scale }) => {
      const crown = (crowns.get(asset) ?? 0) * (typeof scale === "number" ? scale : scale[0]);
      return place.shops.list.flatMap((shop) => {
        const { across, out } = toLocalSpot(shop, x, z);
        const away = Math.hypot(Math.max(0, Math.abs(across) - shop.halfWidth), Math.max(0, shop.back - out, out));
        return away < crown ? [`${asset} in ${shop.trade}`] : [];
      });
    });
    expect(intruders).toEqual([]);
  });

  it("hangs every guitar inside the room and clear of its neighbours", () => {
    const guitars = place.shops.wares.filter(({ id }) => id.split(":")[0]! in GUITAR_MODELS);
    const boxes = guitars.map((home) => {
      const model = GUITAR_MODELS[home.id.split(":")[0] as GuitarKind];
      const shop = place.shops.roomAt(home.x, home.z)!;
      const matrix = matrixOf(homeSpot(home));
      const aside = Math.max(...model.outline.map((spot) => Math.abs(spot[1])));
      const box = new THREE.Box3();
      for (const x of lengthOf(model)) {
        for (const y of [-model.depth, 0]) {
          for (const z of [-aside, aside]) {
            const spot = new THREE.Vector3(x, y, z).applyMatrix4(matrix);
            const { across, out } = toLocalSpot(shop, spot.x, spot.z);
            box.expandByPoint(spot.set(across, spot.y - shop.y, out));
          }
        }
      }
      return { shop, id: home.id, box: box.expandByScalar(-0.01) };
    });
    expect(new Set(boxes.map(({ id }) => id.split(":")[0]))).toEqual(new Set(Object.keys(GUITAR_MODELS)));
    for (const [i, { shop, id, box }] of boxes.entries()) {
      const room = new THREE.Box3(new THREE.Vector3(-shop.halfWidth, 0, shop.back), new THREE.Vector3(shop.halfWidth, SHOP.height - SHOP.floor, SHOP.front));
      expect(room.containsBox(box), id).toBe(true);
      const touching = boxes.slice(i + 1).filter((other) => other.shop === shop && other.box.intersectsBox(box));
      expect(touching.map((other) => `${id} in ${other.id}`)).toEqual([]);
    }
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
