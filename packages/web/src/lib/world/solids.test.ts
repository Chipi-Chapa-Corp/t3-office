import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import {
  type Collider,
  buildOfficeNavGrid,
  distanceToCollider,
  findOfficePath,
  WORLD_SCALE,
} from "@t3-office/protocol";
import { ColliderField } from "../colliderField.ts";
import { loadModel } from "../modelLoader.ts";
import { type BuiltOfficeWorld, buildOfficeWorld3D } from "../office3dBuilder.ts";
import { sampleGroundHeight } from "../physics/groundHeight.ts";
import { createMap } from "../physics/testing/officeMap.ts";
import { MODELS, stubBrowser } from "../physics/testing/realModels.ts";
import { carveGeometries, type KitModels } from "./testing/kitModels.ts";
import { Neighbourhood } from "./neighbourhood.ts";
import { POND, WATER_Y } from "./parkLayout.ts";
import { inQuad, type Placement, SHRUBS, toLocalSpot } from "./plan.ts";
import { collideFurnishing, isSteppedOver, SOFT_PROPS, STEP_OVER } from "./solids.ts";
import { writeWorldSolids } from "./testing/deriveWorldSolids.ts";
import { venueOf } from "../venues/index.ts";

const PLANTED: ReadonlySet<string> = new Set(["bush_a", "hydrangea"]);
const FLOATS = "rubber_duck";
const HANGS_FROM_A_BALLOON = "balloon_basket";
const MAX_GAP = 0.05;
const layout = createMap(8, 7);
let kit: KitModels;
let office: BuiltOfficeWorld;
let place: Neighbourhood;

beforeAll(async () => {
  stubBrowser();
  await Promise.all(MODELS.map((model) => loadModel(model)));
  kit = carveGeometries();
  office = buildOfficeWorld3D(layout);
  place = new Neighbourhood(layout, office.exteriorFootprint);
}, 60_000);
afterAll(() => {
  vi.unstubAllGlobals();
});

describe("the neighbourhood is built the way it looks", () => {
  it("takes the shapes from the carved models themselves (vitest -u regenerates)", async () => {
    await expect(writeWorldSolids(kit)).toMatchFileSnapshot("./solids.generated.ts");
  }, 60_000);

  it("fits out every shop with goods of its own trade that the workshop knows how to carve", () => {
    const { shops } = place;
    const stock = new Map<string, Set<string>>();
    for (const [i, shop] of shops.list.entries()) {
      const goods = shops.fittings[i]!.map(({ placement }) => placement);
      expect(goods.filter(({ asset }) => !kit.has(asset))).toEqual([]);
      for (const { x, z } of goods) {
        const { across, out } = toLocalSpot(shop, x, z);
        expect(Math.abs(across)).toBeLessThan(shop.halfWidth);
        expect(out).toBeGreaterThan(shop.back);
        expect(out).toBeLessThan(0);
      }
      if (!venueOf(shop.trade)) stock.set(shop.trade, new Set([...(stock.get(shop.trade) ?? []), ...goods.map(({ asset }) => asset)]));
    }
    const wares = [...stock.values()].map((assets) => [...assets].sort().join());
    expect(stock.size).toBeGreaterThan(12);
    expect(new Set(wares).size).toBe(stock.size);
  });

  it("stands every prop on the ground", () => {
    const world = { offices: [office], exterior: place, layout };
    const standing = [...place.plan.placements, ...place.garden.placements].filter(
      ({ asset, x, z }) => !SOFT_PROPS.has(asset) && !PLANTED.has(asset) && asset !== HANGS_FROM_A_BALLOON && asset !== FLOATS &&inQuad(place.plan.walkable, x, z),
    );
    const adrift = standing.flatMap(({ asset, x, y, z }) => {
      const gap = y - sampleGroundHeight(world, x, z);
      return Math.abs(gap) > MAX_GAP ? [`${asset} at ${x.toFixed(1)}, ${z.toFixed(1)}: ${gap.toFixed(2)} m`] : [];
    });
    expect(adrift).toEqual([]);
  });

  it("lets a walker push through shrubs and step over stones, slowed and lifted by them", () => {
    const within = ({ x, z }: Placement) => inQuad(place.plan.walkable, x, z);
    const isFree = ({ x, z }: Placement) => place.town.colliders.every((collider) => distanceToCollider(collider, x / WORLD_SCALE, z / WORLD_SCALE) > 0);
    const shrubs = place.garden.placements.filter((prop) => SHRUBS.has(prop.asset) && within(prop));
    const stones = place.garden.placements.filter((prop) => isSteppedOver(prop) && within(prop));
    expect(shrubs.filter(isFree).length).toBeGreaterThan(10);
    expect(stones.filter(isFree).length).toBeGreaterThan(5);
    for (const { x, z } of shrubs) expect(place.town.thicknessAt(x, z)).toBeGreaterThan(0.5);
    for (const { x, z } of stones) {
      expect(place.town.footingAt(x, z)).toBeGreaterThan(0);
      expect(place.town.footingAt(x, z)).toBeLessThanOrEqual(STEP_OVER);
    }
  });

  it("lets whoever jumps into the pond stand in the water, and keeps cars and errands out of it", () => {
    const pond = place.garden.pond!;
    const world = { offices: [office], exterior: place, layout };
    const isIn = (colliders: readonly Collider[], x: number, z: number) => colliders.some((collider) => distanceToCollider(collider, x / WORLD_SCALE, z / WORLD_SCALE) < 0);
    const feetAt = (x: number, z: number) => sampleGroundHeight(world, x, z) + place.open.footingAt(x, z);
    const clearOfTheRim = [0, 0.2, 0.4, 0.6];
    const swims = clearOfTheRim.flatMap((share) => Array.from({ length: 24 }, (_, i) => [pond.x + Math.cos((i / 12) * Math.PI) * POND.halfLength * share, pond.z + Math.sin((i / 12) * Math.PI) * POND.halfWidth * share] as const));
    const duck = place.garden.placements.find(({ asset }) => asset === FLOATS)!;
    for (const [x, z] of swims) {
      expect(feetAt(x, z)).toBeLessThan(WATER_Y);
      if (Math.hypot(x - duck.x, z - duck.z) > 0.8) expect(isIn(place.open.colliders, x, z)).toBe(false);
      expect(isIn(place.open.water, x, z)).toBe(true);
      expect(isIn(place.open.detours, x, z)).toBe(true);
      expect(place.getGround(x, z)).toBe("water");
    }
    expect(feetAt(pond.x, pond.z)).toBeLessThan(WATER_Y - 0.3);
    expect(place.getGround(pond.x, pond.z + pond.r)).not.toBe("water");
  });

  it("leaves a clear way from the kerb to every room", () => {
    const outdoorColliders = [...place.town.colliders, ...collideFurnishing(layout, [])];
    const grid = buildOfficeNavGrid(layout, [], { includeExterior: true, outdoorColliders });
    const field = new ColliderField(outdoorColliders);
    const { kerbX, slotZ } = place.pickupRoad;
    for (const z of slotZ) {
      const kerb = { x: (kerbX + 0.5) / WORLD_SCALE, y: z / WORLD_SCALE };
      for (const { doorRect } of layout.rooms) {
        const route = [kerb, ...findOfficePath(grid, kerb, { x: doorRect.x + doorRect.w / 2, y: doorRect.y + doorRect.h / 2 })];
        for (const [i, to] of route.slice(1).entries()) {
          const from = route[i]!;
          const steps = Math.ceil(Math.hypot(to.x - from.x, to.y - from.y) / 5);
          for (let k = 0; k <= steps; k += 1) {
            const at = { x: from.x + ((to.x - from.x) * k) / steps, y: from.y + ((to.y - from.y) * k) / steps };
            expect(field.around(at.x, at.y).filter((collider) => distanceToCollider(collider, at.x, at.y) <= 0)).toEqual([]);
          }
        }
      }
    }
  }, 30_000);
});
