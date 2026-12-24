import * as THREE from "three";
import {
  BODY_SLAB,
  WORLD_SCALE,
  MODEL_SOLIDS,
  buildOfficeColliders,
  getOfficeExteriorBounds,
  placeSolids,
  type Collider,
  type OfficeLayout,
  type PlacedFurniture,
} from "@t3-office/protocol";
import { createFurnitureMesh, getFurnitureBaseY, syncFurnitureMeshTransform } from "../../furniture3d.ts";
import { buildOfficeWorld3D, getRigChair, toWorldX, toWorldZ } from "../../office3dBuilder.ts";
import { buildSkateparkColliders, buildSkateparkMesh } from "../../skatepark3d.ts";
import { hallPremisesOf } from "../../venues/premises.ts";
import { type RaisedBlock, raiseBuildings } from "../../world/architecture.ts";
import { furnishCellar } from "../../world/cellar/cellarFittings.ts";
import { isBelowStreet } from "../../world/cellar/cellarPlan.ts";
import { raiseCellar } from "../../world/cellar/cellarShell.ts";
import { BUILDING_LIFT, GROUND_Y } from "../../world/cityPlan.ts";
import type { Hall } from "../../world/halls.ts";
import { HouseStage } from "../../world/houses/open/houseStage.ts";
import { KEEPER_GIRTH } from "../../world/keeper.ts";
import { FACADE } from "../../world/facadeShader.ts";
import type { KitModels } from "../../world/testing/kitModels.ts";
import { wrapTown } from "../../world/townMesh.ts";
import { Neighbourhood } from "../../world/neighbourhood.ts";
import { findZones, furnishOffice, layOfficeFloor } from "../../world/officePlan.ts";
import { POND } from "../../world/parkLayout.ts";
import { type Disc, type Placement, type Stance, SHRUBS, toWorldSpot } from "../../world/plan.ts";
import { collideFurnishing, collideLoose, isSteppedOver, OVERHEAD_PROPS, SOFT_PROPS } from "../../world/solids.ts";
import { laySurface } from "../../world/surfaces.ts";
import { solidTriangles } from "../../world/testing/deriveWorldSolids.ts";
import { collideHomes, placeHome } from "../../things/homes.ts";
import { HeightGrid } from "../heightGrid.ts";
import { type Floors, type Foothold, GROUND_FLOOR } from "../../world/floors.ts";
import { sampleFloorUnder } from "../groundHeight.ts";
import { isPassable } from "../passable.ts";

const FLOORS: ReadonlySet<string> = new Set(["cellar_steps"]);

export interface VisibleWorld {
  readonly root: THREE.Object3D;
  readonly colliders: readonly Collider[];
  readonly floorYAt: (x: number, z: number) => number;
  readonly floors: Floors;
  readonly isUpstairs: (spot: Foothold) => boolean;
}

export type SolidParts = ReadonlyMap<string, THREE.BufferGeometry>;

export function extractSolidParts(kit: KitModels): SolidParts {
  return new Map(
    [...kit]
      .filter(([name]) => !name.includes("#"))
      .map(([name, geometry]) => [name, new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(solidTriangles(name, geometry), 3))]),
  );
}

export function standProp({ asset, x, y, z, rotY, roll = 0, scale }: Placement, parts: SolidParts): THREE.Mesh {
  const mesh = new THREE.Mesh(parts.get(asset)!, new THREE.MeshBasicMaterial());
  mesh.name = asset;
  mesh.position.set(x, y, z);
  mesh.rotation.set(0, rotY, roll, "YXZ");
  mesh.scale.set(...(typeof scale === "number" ? ([scale, scale, scale] as const) : scale));
  return mesh;
}

function stripIvy({ stone, ...block }: RaisedBlock): RaisedBlock {
  return { ...block, stone: { ...stone, index: stone.index.filter((vertex) => stone.style[vertex * 4 + 3] !== FACADE.ivy) } };
}

function fillPond({ x, z }: Disc): THREE.Mesh {
  const pond = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 24), new THREE.MeshBasicMaterial());
  pond.name = "pond";
  pond.position.set(x, GROUND_Y, z);
  pond.scale.set(POND.halfLength, 0.8, POND.halfWidth);
  return pond;
}

function shutHall(hall: Hall): THREE.Mesh[] {
  return hall.plan.doors.map(({ quad: { x0, x1, z0, z1 }, low, high }) => {
    const door = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, high - low, z1 - z0), new THREE.MeshBasicMaterial());
    const { x, z } = toWorldSpot(hall, (x0 + x1) / 2, (z0 + z1) / 2);
    door.name = "shut hall";
    door.position.set(x, hall.y + (low + high) / 2, z);
    door.rotation.y = hall.rotY;
    return door;
  });
}

function standKeeper({ x, y, z }: Stance): THREE.Mesh {
  const keeper = new THREE.Mesh(new THREE.CylinderGeometry(KEEPER_GIRTH, KEEPER_GIRTH, 1.7, 16).translate(0, 0.85, 0), new THREE.MeshBasicMaterial());
  keeper.name = "shopkeeper";
  keeper.position.set(x, y, z);
  return keeper;
}

export function buildVisibleWorld(layout: OfficeLayout, furniture: readonly PlacedFurniture[], parts: SolidParts): VisibleWorld {
  const root = new THREE.Group();
  const office = buildOfficeWorld3D(layout);
  const exterior = new Neighbourhood(layout, office.exteriorFootprint);
  const { plan, garden } = exterior;
  const zones = findZones(exterior.office, furniture);
  const bollards = plan.gates.flatMap((gate) => gate.bollards);
  const props = [...plan.placements, ...plan.parked, ...bollards, ...garden.placements, ...exterior.things.map(placeHome), ...furnishOffice(exterior.office, zones, furniture).placements];
  const buildings = wrapTown(raiseBuildings(plan.buildings, GROUND_Y + BUILDING_LIFT).map(stripIvy));
  buildings.name = "buildings";
  const ground = [layOfficeFloor(exterior.office, zones), ...exterior.ground].map(laySurface);
  ["office floor", "city ground", "garden ground"].forEach((name, i) => (ground[i]!.name = name));
  const cellar = wrapTown([raiseCellar(plan.cellar)]);
  cellar.name = "cellar";
  const houses = new HouseStage(exterior.houses, plan.buildings);
  for (const { rooms: [ground] } of exterior.houses.list) houses.approach(ground!, null);
  houses.root.name = "open houses";
  root.add(cellar, ...furnishCellar(plan.cellar).filter(({ asset }) => !OVERHEAD_PROPS.has(asset)).map((placement) => standProp(placement, parts)));
  root.add(office.root, buildSkateparkMesh(layout), buildings, houses.root, fillPond(garden.pond!), ...ground);
  const fittings = exterior.shops.fittings.flat().map(({ placement }) => placement);
  root.add(...fittings.flatMap((placement) => (OVERHEAD_PROPS.has(placement.asset) ? [] : [standProp(placement, parts)])));
  root.add(...exterior.shops.halls.flatMap(shutHall));
  root.add(...exterior.shops.posts.flatMap((post) => (post ? [standKeeper(post)] : [])));
  root.add(...props.filter((prop) => !SOFT_PROPS.has(prop.asset) && !SHRUBS.has(prop.asset) && (FLOORS.has(prop.asset) || !isSteppedOver(prop))).map((prop) => standProp(prop, parts)));
  const world = { offices: [office], exterior, layout };
  for (const item of furniture) {
    const mesh = createFurnitureMesh(item.kind);
    syncFurnitureMeshTransform(mesh, item, getFurnitureBaseY(item.x, item.y, world));
    root.add(mesh);
  }
  root.updateMatrixWorld(true);
  return {
    root,
    colliders: [
      ...buildOfficeColliders(layout, furniture),
      ...placeSolids(office.agentRigs.map(getRigChair), MODEL_SOLIDS),
      ...buildSkateparkColliders(layout),
      ...exterior.colliders,
      ...hallPremisesOf(exterior.shops.halls).flatMap(({ doorways }) => doorways),
      ...exterior.parked,
      ...collideHomes(exterior.things),
      ...collideLoose([...props, ...fittings]),
      ...collideFurnishing(layout, furniture),
    ],
    floorYAt: (x, z) => {
      const deepest = isBelowStreet(plan.cellar, x, z, plan.cellar.y) ? exterior.floors.under(x, plan.cellar.y, z, 0) : null;
      return deepest && deepest.floor !== GROUND_FLOOR ? deepest.y : sampleFloorUnder(world, x, 0, z, 0);
    },
    floors: exterior.floors,
    isUpstairs: (spot) => {
      const level = exterior.floors.levelOf(spot, 0);
      return exterior.houses.list.some((house) => house.storeyAt(spot.x, spot.z, level) !== null && level > house.rooms[0]!.y + ON_THE_FLOOR);
    },
  };
}

const ON_THE_FLOOR = 0.05;
const LOWEST_FLOOR = -3.25;
const HIGHEST_FLOOR = 4.5;
export const CEILING_SLACK = 0.15;

export interface VisibleSolids {
  readonly grid: HeightGrid;
  readonly distance: Float32Array;
  readonly names: readonly string[];
}

function describeMesh(mesh: THREE.Mesh): string {
  const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
  const ancestors: string[] = [];
  mesh.traverseAncestors((node) => {
    if (node.name) ancestors.unshift(node.name);
  });
  const looks = materials.flatMap((material) =>
    material instanceof THREE.MeshStandardMaterial ? material.name || `#${material.color.getHexString()}` : [],
  );
  return [...ancestors, mesh.name || mesh.geometry.type, ...looks].join("/");
}

function isUnseen({ material }: THREE.Mesh): boolean {
  return !Array.isArray(material) && !material.colorWrite;
}

export function rasterizeVisible(world: VisibleWorld, layout: OfficeLayout, cell: number): VisibleSolids {
  const bounds = getOfficeExteriorBounds(layout);
  const margin = 3;
  const grid = new HeightGrid(
    toWorldX(bounds.x) - margin,
    toWorldZ(bounds.y) - margin,
    toWorldX(bounds.x + bounds.w) + margin,
    toWorldZ(bounds.y + bounds.h) + margin,
    cell,
    world.floorYAt,
    BODY_SLAB.to + CEILING_SLACK,
  );
  const names: string[] = [];
  const instance = new THREE.Matrix4();
  const matrix = new THREE.Matrix4();
  const box = new THREE.Box3();
  const vertex = new THREE.Vector3();
  world.root.traverse((object) => {
    if (!(object instanceof THREE.Mesh) || isPassable(object) || isUnseen(object)) return;
    const position = object.geometry.getAttribute("position");
    const index = object.geometry.getIndex()?.array ?? null;
    object.geometry.computeBoundingBox();
    const owner = names.push(describeMesh(object)) - 1;
    const count = object instanceof THREE.InstancedMesh ? object.count : 1;
    for (let i = 0; i < count; i += 1) {
      matrix.copy(object.matrixWorld);
      if (object instanceof THREE.InstancedMesh) {
        object.getMatrixAt(i, instance);
        matrix.multiply(instance);
      }
      box.copy(object.geometry.boundingBox!).applyMatrix4(matrix);
      if (box.max.x < grid.minX || box.max.z < grid.minZ || box.min.x > grid.x(grid.cols - 1) || box.min.z > grid.z(grid.floor.length - 1)) continue;
      if (box.max.y < LOWEST_FLOOR - 0.1 || box.min.y > HIGHEST_FLOOR + BODY_SLAB.to + CEILING_SLACK) continue;
      const positions = new Float32Array(position.count * 3);
      for (let v = 0; v < position.count; v += 1) {
        vertex.fromBufferAttribute(position, v).applyMatrix4(matrix).toArray(positions, v * 3);
      }
      grid.addTriangles(positions, index, owner);
    }
  });
  return { grid, names, distance: grid.distanceTo((i) => grid.owner[i]! >= 0) };
}

export function toWorldDistance(layoutDistance: number): number {
  return layoutDistance * WORLD_SCALE;
}
