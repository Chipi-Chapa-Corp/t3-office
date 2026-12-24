import * as THREE from "three";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import {
  buildOfficeColliders,
  buildOfficeNavGrid,
  distanceToCollider,
  findOfficePath,
  MODEL_SOLIDS,
  type OfficeLayout,
  placeSolids,
  WORLD_SCALE,
} from "@t3-office/protocol";
import { loadModel } from "../modelLoader.ts";
import { buildOfficeWorld3D, getRigChair } from "../office3dBuilder.ts";
import { sampleGroundHeight } from "../physics/groundHeight.ts";
import { createMap } from "../physics/testing/officeMap.ts";
import { listModelFiles, stubBrowser } from "../physics/testing/realModels.ts";
import type { VisibleWorld } from "../physics/testing/visibleWorld.ts";
import { walkEverywhere } from "../physics/testing/walkEverywhere.ts";
import { buildSkateparkColliders, buildSkateparkMesh } from "../skatepark3d.ts";
import { raiseBuildings } from "./architecture.ts";
import { BUILDING_LIFT, GROUND_Y } from "./cityPlan.ts";
import { POND } from "./gardenPlan.ts";
import { type Kit, unpackKit } from "./kit.ts";
import { Neighbourhood } from "./neighbourhood.ts";
import { findZones, furnishOffice } from "./officePlan.ts";
import { inQuad, type Placement } from "./plan.ts";
import { collideFurnishing, isSteppedOver, SHRUBS, SOFT_PROPS, STEP_OVER } from "./solids.ts";
import { solidTriangles, writeWorldSolids } from "./testing/deriveWorldSolids.ts";
import { carveKit } from "./workshop.ts";

const PLANTED: ReadonlySet<string> = new Set(["bush_a"]);
const MAX_GAP = 0.05;
const layout = createMap(8, 7);
let kit: Kit;
let solidParts: ReadonlyMap<string, THREE.BufferGeometry>;

beforeAll(async () => {
  stubBrowser();
  await Promise.all(listModelFiles().map((model) => loadModel(model)));
  kit = unpackKit(carveKit());
  solidParts = new Map([...kit.keys()].filter((name) => !name.includes("#")).map((name) => [name, solidPart(name)]));
}, 60_000);
afterAll(() => {
  vi.unstubAllGlobals();
});

function solidPart(asset: string): THREE.BufferGeometry {
  return new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(solidTriangles(asset, kit.get(asset)!), 3));
}

function stand({ asset, x, y, z, rotY, scale }: Placement): THREE.Mesh {
  const mesh = new THREE.Mesh(solidParts.get(asset)!, new THREE.MeshBasicMaterial());
  mesh.name = asset;
  mesh.position.set(x, y, z);
  mesh.rotation.y = rotY;
  mesh.scale.set(...(typeof scale === "number" ? ([scale, scale, scale] as const) : scale));
  return mesh;
}

function buildExperimentalWorld(layout: OfficeLayout): VisibleWorld {
  const root = new THREE.Group();
  const office = buildOfficeWorld3D(layout);
  const place = new Neighbourhood(layout, office.exteriorFootprint);
  const { plan, garden } = place;
  const furnishing = furnishOffice(place.office, findZones(place.office, []), []).placements;
  const bollards = plan.gates.flatMap((gate) => gate.bollards);
  const props = [...plan.placements, ...bollards, ...garden.placements, ...furnishing];
  const pond = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 24), new THREE.MeshBasicMaterial());
  pond.name = "pond";
  pond.position.set(garden.pond!.x, GROUND_Y, garden.pond!.z);
  pond.scale.set(POND.halfLength, 0.8, POND.halfWidth);
  const buildings = raiseBuildings(plan.buildings, GROUND_Y + BUILDING_LIFT).root;
  buildings.name = "buildings";
  const surfaces = [place.surfaces.build(), place.yard.build()];
  surfaces.forEach((surface, i) => (surface.name = ["city ground", "garden ground"][i]!));
  root.add(office.root, buildSkateparkMesh(layout), buildings, pond, ...surfaces);
  root.add(...props.filter((prop) => !SOFT_PROPS.has(prop.asset) && !SHRUBS.has(prop.asset) && !isSteppedOver(prop)).map(stand));
  root.updateMatrixWorld(true);
  const world = { offices: [office], exterior: place, layout };
  return {
    root,
    colliders: [
      ...buildOfficeColliders(layout, []),
      ...placeSolids(office.agentRigs.map(getRigChair), MODEL_SOLIDS),
      ...buildSkateparkColliders(layout),
      ...place.colliders,
      ...collideFurnishing(layout, []),
    ],
    floorYAt: (x, z) => sampleGroundHeight(world, x, z),
  };
}

describe("in the experimental artstyle what looks solid is solid, and what stops a player is visible", () => {
  it("takes the shapes from the carved models themselves (vitest -u regenerates)", async () => {
    await expect(writeWorldSolids(kit)).toMatchFileSnapshot("./solids.generated.ts");
  }, 60_000);

  it("holds everywhere a player can walk", () => {
    const { reached, ...findings } = walkEverywhere(buildExperimentalWorld(layout), layout);
    expect(reached).toBeGreaterThan(5000);
    const walkedThrough = findings.walkedThrough.filter((what) => !what.startsWith("Skatepark"));
    expect({ ...findings, walkedThrough }).toEqual({ invisibleWalls: [], walkedThrough: [], offTheGround: [] });
  }, 90_000);

  it("fits out every shop with goods of its own trade that the workshop knows how to carve", () => {
    const { buildings } = new Neighbourhood(layout, buildOfficeWorld3D(layout).exteriorFootprint).plan;
    const shops = buildings.filter(({ kind, sign }) => kind === "shop" && sign >= 0);
    const stock = new Map<number, Set<string>>();
    for (const shop of shops) {
      const { indoors, outdoors } = raiseBuildings([shop], GROUND_Y);
      expect([...indoors, ...outdoors].filter(({ asset }) => !kit.has(asset))).toEqual([]);
      const reach = Math.hypot(shop.w / 2, shop.d);
      expect(indoors.filter(({ x, z }) => Math.hypot(x - shop.x, z - shop.z) > reach)).toEqual([]);
      stock.set(shop.sign, new Set([...(stock.get(shop.sign) ?? []), ...indoors.map(({ asset }) => asset)]));
    }
    const wares = [...stock.values()].map((assets) => [...assets].sort().join());
    expect(stock.size).toBeGreaterThan(12);
    expect(new Set(wares).size).toBe(stock.size);
  });

  it("stands every prop on the ground", () => {
    const office = buildOfficeWorld3D(layout);
    const place = new Neighbourhood(layout, office.exteriorFootprint);
    const world = { offices: [office], exterior: place, layout };
    const standing = [...place.plan.placements, ...place.garden.placements].filter(
      ({ asset, x, z }) => !SOFT_PROPS.has(asset) && !PLANTED.has(asset) && inQuad(place.plan.walkable, x, z),
    );
    const adrift = standing.flatMap(({ asset, x, y, z }) => {
      const gap = y - sampleGroundHeight(world, x, z);
      return Math.abs(gap) > MAX_GAP ? [`${asset} at ${x.toFixed(1)}, ${z.toFixed(1)}: ${gap.toFixed(2)} m`] : [];
    });
    expect(adrift).toEqual([]);
  });

  it("lets a walker push through shrubs and step over stones, slowed and lifted by them", () => {
    const place = new Neighbourhood(layout, buildOfficeWorld3D(layout).exteriorFootprint);
    const within = ({ x, z }: Placement) => inQuad(place.plan.walkable, x, z);
    const isFree = ({ x, z }: Placement) => place.colliders.every((collider) => distanceToCollider(collider, x / WORLD_SCALE, z / WORLD_SCALE) > 0);
    const shrubs = place.garden.placements.filter((prop) => SHRUBS.has(prop.asset) && within(prop));
    const stones = place.garden.placements.filter((prop) => isSteppedOver(prop) && within(prop));
    expect(shrubs.filter(isFree).length).toBeGreaterThan(10);
    expect(stones.filter(isFree).length).toBeGreaterThan(5);
    for (const { x, z } of shrubs) expect(place.thicknessAt(x, z)).toBeGreaterThan(0.5);
    for (const { x, z } of stones) {
      expect(place.footingAt(x, z)).toBeGreaterThan(0);
      expect(place.footingAt(x, z)).toBeLessThanOrEqual(STEP_OVER);
    }
  });

  it("leaves a clear way from the kerb to every room", () => {
    const place = new Neighbourhood(layout, buildOfficeWorld3D(layout).exteriorFootprint);
    const outdoorColliders = [...place.colliders, ...collideFurnishing(layout, [])];
    const grid = buildOfficeNavGrid(layout, [], { includeExterior: true, outdoorColliders });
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
            expect(Math.min(...outdoorColliders.map((collider) => distanceToCollider(collider, at.x, at.y)))).toBeGreaterThan(0);
          }
        }
      }
    }
  }, 30_000);
});
