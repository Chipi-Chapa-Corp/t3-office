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
import { buildBoundary } from "../../boundary3d.ts";
import { type BuiltExteriorWorld, buildExteriorWorld } from "../../exteriorWorld3d.ts";
import { createFurnitureMesh, getFurnitureBaseY, syncFurnitureMeshTransform } from "../../furniture3d.ts";
import { buildOfficeWorld3D, getRigChair, toWorldX, toWorldZ } from "../../office3dBuilder.ts";
import {
  buildSkateparkColliders,
  buildSkateparkMesh,
  getSkateparkWorldRect,
} from "../../skatepark3d.ts";
import { getInkOutlineMaterial } from "../../stylizedToon.ts";
import { HeightGrid } from "../heightGrid.ts";
import { sampleGroundHeight } from "../groundHeight.ts";
import { isPassable } from "../passable.ts";

export interface VisibleWorld {
  readonly root: THREE.Object3D;
  readonly exterior: BuiltExteriorWorld;
  readonly colliders: readonly Collider[];
  readonly floorYAt: (x: number, z: number) => number;
}

export function buildVisibleWorld(layout: OfficeLayout, furniture: readonly PlacedFurniture[]): VisibleWorld {
  const root = new THREE.Group();
  const office = buildOfficeWorld3D(layout);
  const { width, depth, centerX, centerZ } = office.exteriorFootprint;
  const hall = layout.hallwayRect;
  const exterior = buildExteriorWorld(
    width,
    depth,
    8,
    centerX,
    centerZ,
    getSkateparkWorldRect(layout),
    toWorldZ(hall.y + hall.h / 2),
  );
  const world = { office, exterior, layout };
  const boundary = buildBoundary(layout, exterior)!;
  root.add(office.root, exterior.root, buildSkateparkMesh(layout), boundary.root);
  for (const item of furniture) {
    const mesh = createFurnitureMesh(item.kind);
    syncFurnitureMeshTransform(mesh, item, getFurnitureBaseY(item.x, item.y, world));
    root.add(mesh);
  }
  root.updateMatrixWorld(true);
  return {
    root,
    exterior,
    colliders: [
      ...buildOfficeColliders(layout, furniture),
      ...placeSolids(office.agentRigs.map(getRigChair), MODEL_SOLIDS),
      ...buildSkateparkColliders(layout),
      ...exterior.colliders,
      ...boundary.colliders,
    ],
    floorYAt: (x, z) => sampleGroundHeight(world, x, z),
  };
}

const LOWEST_FLOOR = -0.36;
const HIGHEST_FLOOR = 4;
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
  const looks = materials.map((material) =>
    material instanceof THREE.MeshStandardMaterial ? material.name || `#${material.color.getHexString()}` : material.type,
  );
  return [...ancestors, mesh.name || mesh.geometry.type, ...looks].join("/");
}

function isInkOutline(mesh: THREE.Mesh): boolean {
  return mesh.userData.isInkOutline === true || mesh.material === getInkOutlineMaterial();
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
    if (!(object instanceof THREE.Mesh) || isInkOutline(object) || isPassable(object)) return;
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
