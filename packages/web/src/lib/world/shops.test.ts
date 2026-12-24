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
import { hungIn } from "./roomLight.ts";
import { TownSeats } from "./seats.ts";
import { furnishShop } from "./shopFittings.ts";
import { sunniestNear } from "./shopRooms.ts";
import { Shops } from "./shops.ts";
import { collideProps } from "./solids.ts";
import { stepsInside } from "./testing/shopFloor.ts";
import { venueOf } from "../venues/index.ts";

const layout = createMap(3, 3);
const FRAME = 1 / 60;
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
    const walker: DoorActorProximity = { ...at(time / seconds), y: shop.y, ...pace };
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
    expect(shops.stepDoors([{ ...next, y: open.y, vx: 0, vz: 0 }], FRAME)).toHaveLength(1);
  });

  it("leaves a way from the pavement to the far end of the room", () => {
    expect(reachable.length).toBeGreaterThan(12);
    for (const shop of reachable) expect(Math.min(...stepsInside(shop, place.town.colliders).map(({ out }) => out)), shop.trade).toBeLessThan(shop.back + 1.3);
  });

  it("keeps everybody who sits or plays in it on the inner side of its window", () => {
    const seats = place.shops.list.flatMap((shop, i) => new TownSeats(place.shops.fittings[i]!.map(({ placement }) => placement)).all.map(({ id, x, z }) => ({ id, trade: shop.trade, out: toLocalSpot(shop, x, z).out })));
    expect(seats.length).toBeGreaterThan(10);
    expect(seats.filter(({ out }) => out > SHOP.front - PLAYER_COLLISION_RADIUS * WORLD_SCALE)).toEqual([]);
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

  it("has a lamp to see by, hanging inside its own walls", () => {
    for (const [i, shop] of place.shops.list.entries()) {
      const lamps = hungIn(shop, place.shops.fittings[i]!.map(({ placement }) => placement));
      expect(lamps.length > 0 || venueOf(shop.trade) !== undefined, shop.trade).toBe(true);
      for (const { x, y, z } of lamps) expect(place.shops.roomAt(x, z, y), shop.trade).toBe(shop);
    }
  });

  it("lets the sun in fully around a visitor, and moves it to the next shop only while nobody could see a jump", () => {
    for (const shop of place.shops.list) {
      const middle = toWorldSpot(shop, 0, shop.back / 2);
      expect(sunniestNear(place.shops.list, new THREE.Vector3(middle.x, shop.y, middle.z))).toEqual([shop, 1]);
      let [last, share] = [shop as Shop | null, 1];
      for (let along = 0; along < 30; along += 0.05) {
        const { x, z } = toWorldSpot(shop, along, 1.5);
        const [next, now] = sunniestNear(place.shops.list, new THREE.Vector3(x, shop.y, z));
        if (next !== last && along > 0) expect(Math.max(share, now)).toBeLessThan(0.02);
        [last, share] = [next, now];
      }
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
