import { WORLD_SCALE } from "@t3-office/protocol";
import * as THREE from "three";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { BenchStore } from "../benchStore.ts";
import { createMap } from "../physics/testing/officeMap.ts";
import { MODELS as FURNITURE, stubBrowser } from "../physics/testing/realModels.ts";
import { loadModel } from "../modelLoader.ts";
import { blockOf } from "../motoring/bump.ts";
import { Chassis, CLIMBS, restOn } from "../motoring/chassis.ts";
import { parkHidden } from "../motoring/homes.ts";
import { MODELS as MODELS_OF_CARS } from "../motoring/models.ts";
import { Kit } from "../world/kitMesh.ts";
import type { Neighbourhood } from "../world/neighbourhood.ts";
import { packProps } from "../world/propPack.ts";
import { drawTown } from "../world/testing/openTown.ts";
import type { EggFrame, Lot, Spot } from "./egg.ts";
import { Eggs } from "./eggs.ts";
import { PORTS } from "./box/ports.ts";
import { landingAt } from "./games/policeBox.ts";
import { surveyLot } from "./lot.ts";
import { MODELS } from "./models.ts";
import { EGG_SPOTS, type EggSpot } from "./spots.ts";
import { Playground } from "./testing/playground.ts";

const NEEDS_NOBODY: readonly EggSpot[] = ["platform_934", "stonks_board", "payphone", "deadlock_urn", "valheim_portal"];

let town: Neighbourhood;
let lot: Lot;
let eggs: Eggs;
let ground: Playground;
const walk = (at: Spot, clock: number): EggFrame => ({ dt: 1 / 60, clock, clockMinute: 0, night: 1, rain: 0, eye: new THREE.Vector3(at.x, 10, at.z + 10), focus: new THREE.Vector3(at.x, at.y, at.z), you: { ...ground.you, ...at }, others: [], flying: [], cars: [] });

beforeAll(async () => {
  stubBrowser();
  await Promise.all(FURNITURE.map((model) => loadModel(model)));
  const layout = createMap(3, 3);
  town = drawTown(layout);
  const { garden: { pond }, plan: { buildings } } = town;
  lot = surveyLot(town, layout);
  ground = new Playground([]);
  eggs = new Eggs({ kit: new Kit(packProps(MODELS).kit) }, { lot, pond: pond && { ...pond, y: lot.groundAt(pond.x, pond.z) }, buildings }, new BenchStore(() => undefined, () => 0), ground.stage.memory, ground.stage);
}, 60_000);

afterAll(() => {
  eggs.dispose();
  vi.unstubAllGlobals();
});

describe("the hidden games in the real town", () => {
  it("all have their place", () => {
    expect((Object.keys(EGG_SPOTS) as EggSpot[]).filter((asset) => !lot.find(asset))).toEqual([]);
    expect(lot.all("payphone").length).toBeGreaterThanOrEqual(3);
  });

  it("can all be walked up to, and say what to do there", () => {
    const silent = (Object.keys(EGG_SPOTS) as EggSpot[]).filter((asset) => !NEEDS_NOBODY.includes(asset)).filter((asset) => {
      const place = lot.find(asset)!;
      const { reach } = EGG_SPOTS[asset];
      const spot = Array.from({ length: 48 }, (_, i) => ({ x: place.x + Math.sin(i / 2) * reach * (0.5 + (i % 5) * 0.1), y: place.y, z: place.z + Math.cos(i / 2) * reach * (0.5 + (i % 5) * 0.1) })).find(({ x, z }) => lot.isFree(x, z));
      if (!spot) return true;
      eggs.step(walk(spot, 100));
      return eggs.offerNear({ isForGifts: false }) === null && eggs.hud === null;
    });
    expect(silent).toEqual([]);
  });

  it("have a car that pulls out into the street without touching anything", () => {
    const [home] = parkHidden(town);
    const { handling } = MODELS_OF_CARS[home!.model];
    const heightAt = (x: number, z: number) => town.sampleGroundY(x, z);
    const chassis = new Chassis(handling, { ...home!, ...restOn({ heightAt }, home!, handling) });
    const still = town.open.colliders.filter(({ x, y, top }) => top > CLIMBS && Math.hypot(x * WORLD_SCALE - home!.x, y * WORLD_SCALE - home!.z) < 30).map(blockOf);
    let hit = 0;
    for (let frame = 0; frame < 150; frame += 1) {
      chassis.drive({ drive: 0.4, steer: 0, isHandbrakeOn: false }, { heightAt, gripAt: () => 1, dragAt: () => 0, still, moving: [] }, 1 / 60);
      hit = Math.max(hit, chassis.takeHit());
    }
    expect(hit).toBe(0);
    expect(Math.hypot(chassis.body.x - home!.x, chassis.body.z - home!.z)).toBeGreaterThan(5);
  });

  it("land whoever flies on free ground near every port", () => {
    expect(PORTS.filter((port) => !landingAt(lot, port))).toEqual([]);
  });

  it("leave whoever walks elsewhere alone", () => {
    eggs.step(walk({ x: 0, y: 0, z: 0 }, 200));
    expect(eggs.bearing).toEqual({ head: 1, pace: 1, gravity: 1, hours: 0 });
    expect(eggs.press("Digit1")).toBe(false);
    expect(eggs.offerNear({ isForGifts: false })).toBeNull();
  });
});
