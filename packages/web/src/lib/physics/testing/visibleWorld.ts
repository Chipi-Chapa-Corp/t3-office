import * as THREE from "three";
import {
  BODY_SLAB,
  WORLD_SCALE,
  MODEL_SOLIDS,
  buildOfficeColliders,
  getWalkableRects,
  placeSolids,
  type Collider,
  type OfficeLayout,
  type PlacedFurniture,
  type Rect,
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
import { raiseStairwell } from "../../world/houses/open/stairwell.ts";
import { isReachedFromYard } from "../../world/houses/yard.ts";
import { furnishYardPerch } from "../../world/houses/yardPerch.ts";
import { planYardStair } from "../../world/houses/yardStair.ts";
import { KEEPER_GIRTH } from "../../world/keeper.ts";
import { FACADE } from "../../world/facadeShader.ts";
import type { KitModels } from "../../world/testing/kitModels.ts";
import { wrapTown } from "../../world/townMesh.ts";
import { findZones, furnishOffice, layOfficeFloor } from "../../world/officePlan.ts";
import { POND } from "../../world/parkLayout.ts";
import type { Neighbourhood } from "../../world/neighbourhood.ts";
import { type Disc, inQuad, type Placement, type Stance, SHRUBS, toLocalSpot, toWorldSpot } from "../../world/plan.ts";
import { collideFurnishing, collideLoose, isSteppedOver, OVERHEAD_PROPS, SOFT_PROPS } from "../../world/solids.ts";
import type { PackedSurface } from "../../world/surfaceBuilder.ts";
import { laySurface } from "../../world/surfaces.ts";
import { solidTriangles } from "../../world/testing/deriveWorldSolids.ts";
import { drawTown, walkInto } from "../../world/testing/openTown.ts";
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
  readonly exterior: Neighbourhood;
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

function standWalls(name: string, blocks: readonly RaisedBlock[]): THREE.Object3D {
  const { root } = wrapTown(blocks.map(stripIvy));
  root.name = name;
  return root;
}

function standGround(name: string, surface: PackedSurface): THREE.Mesh {
  const ground = laySurface(surface);
  ground.name = name;
  return ground;
}

export async function buildVisibleWorld(layout: OfficeLayout, furniture: readonly PlacedFurniture[], parts: SolidParts): Promise<VisibleWorld> {
  const root = new THREE.Group();
  const office = buildOfficeWorld3D(layout);
  const exterior = drawTown(layout);
  for (const quarter of exterior.quarters) await walkInto(exterior, quarter);
  const { open } = exterior;
  const quarters = exterior.quarters.map(({ standing }) => standing!.blueprint);
  const { plan, garden } = exterior;
  const zones = findZones(exterior.office, furniture);
  const bollards = plan.gates.flatMap((gate) => gate.bollards);
  const props = [...plan.placements, ...plan.parked, ...bollards, ...garden.placements, ...quarters.flatMap(({ plan: { placements }, own }) => [...placements, ...own.placements]), ...open.things.map(placeHome), ...furnishOffice(exterior.office, zones, furniture).placements];
  const [cityGround, gardenGround] = exterior.ground;
  root.add(
    standWalls("buildings", raiseBuildings(plan.buildings, GROUND_Y + BUILDING_LIFT)),
    standWalls("cellar", [raiseCellar(plan.cellar)]),
    standGround("office floor", layOfficeFloor(exterior.office, zones)),
    standGround("city ground", cityGround!),
    standGround("garden ground", gardenGround!),
    ...quarters.flatMap(({ walls, ground }) => [standWalls("quarter buildings", walls.flatMap(({ glimpse, ...block }) => (glimpse ? [block, glimpse] : [block]))), standGround("quarter ground", ground)]),
  );
  const stairwells = open.houses.list.map(({ building, plan }) => raiseStairwell(building, plan));
  const perches = open.houses.list.flatMap(({ building }) => (isReachedFromYard(building) ? furnishYardPerch(building) : []));
  root.add(...[...furnishCellar(plan.cellar), ...stairwells.flatMap(({ outdoors }) => outdoors), ...perches].filter(({ asset }) => !OVERHEAD_PROPS.has(asset)).map((placement) => standProp(placement, parts)));
  root.add(office.root, standWalls("open houses", stairwells), buildSkateparkMesh(layout), fillPond(garden.pond!));
  const fittings = open.shops.all.flatMap((shops) => shops.fittings.flat()).map(({ placement }) => placement);
  root.add(...fittings.flatMap((placement) => (OVERHEAD_PROPS.has(placement.asset) ? [] : [standProp(placement, parts)])));
  const halls = open.shops.all.flatMap((shops) => shops.halls);
  root.add(...halls.flatMap(shutHall));
  root.add(...open.shops.all.flatMap(({ posts }) => posts).flatMap((post) => (post ? [standKeeper(post)] : [])));
  root.add(...props.filter((prop) => !SOFT_PROPS.has(prop.asset) && !SHRUBS.has(prop.asset) && (FLOORS.has(prop.asset) || !isSteppedOver(prop))).map((prop) => standProp(prop, parts)));
  const world = { offices: [office], exterior, layout };
  const climbs = open.houses.list.flatMap(({ building }) => {
    if (!isReachedFromYard(building)) return [];
    const { flight, landing } = planYardStair(building);
    return [flight, landing].map((quad) => ({ building, quad }));
  });
  const isOnYardStair = ({ x, z }: Foothold): boolean =>
    climbs.some(({ building, quad }) => {
      const { across, out } = toLocalSpot(building, x, z);
      return inQuad(quad, across, out);
    });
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
      ...open.colliders,
      ...hallPremisesOf(halls).flatMap(({ doorways }) => doorways),
      ...exterior.parked,
      ...collideHomes(open.things),
      ...collideLoose([...props, ...fittings]),
      ...collideFurnishing(layout, furniture),
    ],
    floorYAt: (x, z) => {
      const deepest = isBelowStreet(plan.cellar, x, z, plan.cellar.y) ? exterior.floors.under(x, plan.cellar.y, z, 0) : null;
      return deepest && deepest.floor !== GROUND_FLOOR ? deepest.y : sampleFloorUnder(world, x, 0, z, 0);
    },
    floors: exterior.floors,
    exterior,
    isUpstairs: (spot) => {
      const level = exterior.floors.levelOf(spot, 0);
      if (spot.floor !== GROUND_FLOOR && isOnYardStair(spot)) return true;
      return exterior.open.houses.list.some((house) => house.storeyAt(spot.x, spot.z, level) !== null && level > house.rooms[0]!.y + ON_THE_FLOOR);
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

export const STEP = 10;

export function boundsOfWalk(layout: OfficeLayout): Rect {
  const rects = getWalkableRects(layout);
  const [first] = rects;
  const before = (at: number, least: number) => at - Math.ceil((at - least) / STEP) * STEP;
  const [x, y] = [before(first!.x, Math.min(...rects.map((rect) => rect.x))), before(first!.y, Math.min(...rects.map((rect) => rect.y)))];
  return { x, y, w: Math.max(...rects.map((rect) => rect.x + rect.w)) - x, h: Math.max(...rects.map((rect) => rect.y + rect.h)) - y };
}

export function rasterizeVisible(world: VisibleWorld, layout: OfficeLayout, cell: number): VisibleSolids {
  const bounds = boundsOfWalk(layout);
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
      const m = matrix.elements;
      for (let v = 0; v < position.count; v += 1) {
        const [x, y, z] = [position.getX(v), position.getY(v), position.getZ(v)];
        positions[v * 3] = m[0] * x + m[4] * y + m[8] * z + m[12];
        positions[v * 3 + 1] = m[1] * x + m[5] * y + m[9] * z + m[13];
        positions[v * 3 + 2] = m[2] * x + m[6] * y + m[10] * z + m[14];
      }
      grid.addTriangles(positions, index, owner);
    }
  });
  return { grid, names, distance: grid.distanceTo((i) => grid.owner[i]! >= 0) };
}

export function toWorldDistance(layoutDistance: number): number {
  return layoutDistance * WORLD_SCALE;
}
