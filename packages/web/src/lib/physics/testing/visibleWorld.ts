import * as THREE from "three";
import {
  WORLD_SCALE,
  buildOfficeColliders,
  getOfficeExteriorBounds,
  type Collider,
  type OfficeLayout,
  type PlacedFurniture,
} from "@t3-office/protocol";
import { buildBoundary } from "../../boundary3d.ts";
import { isPointInsideBuilding } from "../../collisions.ts";
import { buildExteriorWorld } from "../../exteriorWorld3d.ts";
import { createFurnitureMesh, getFurnitureBaseY, syncFurnitureMeshTransform } from "../../furniture3d.ts";
import { buildOfficeWorld3D, toLayoutX, toLayoutY, toWorldX, toWorldZ } from "../../office3dBuilder.ts";
import {
  buildSkateparkColliders,
  buildSkateparkMesh,
  getSkateparkWorldRect,
  sampleSkateparkSurface,
} from "../../skatepark3d.ts";
import { BODY_SLAB, HeightGrid } from "../heightGrid.ts";
import { isPassable } from "../passable.ts";

export interface VisibleWorld {
  readonly root: THREE.Object3D;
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
  const boundary = buildBoundary(layout, exterior);
  root.add(office.root, exterior.root, buildSkateparkMesh(layout), boundary.root);
  for (const item of furniture) {
    const mesh = createFurnitureMesh(item.kind);
    syncFurnitureMeshTransform(mesh, item, getFurnitureBaseY(item.x, item.y, layout));
    root.add(mesh);
  }
  root.updateMatrixWorld(true);
  return {
    root,
    colliders: [
      ...buildOfficeColliders(layout, furniture),
      ...buildSkateparkColliders(layout),
      ...exterior.colliders,
      ...boundary.colliders,
    ],
    floorYAt: (x, z) => {
      const layoutX = toLayoutX(x);
      const layoutY = toLayoutY(z);
      if (isPointInsideBuilding(layoutX, layoutY, layout)) return 0;
      const ramp = sampleSkateparkSurface(layoutX, layoutY, layout);
      return exterior.sampleGroundY(x, z) + ramp.surfaceY;
    },
  };
}

export interface VisibleSolids {
  readonly grid: HeightGrid;
  readonly distance: Float32Array;
  readonly names: readonly string[];
}

function describeMesh(mesh: THREE.Mesh): string {
  const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
  return [mesh.parent?.name, mesh.name, ...materials.map((material) => material.name || material.type)]
    .filter(Boolean)
    .join("/");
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
  );
  const names: string[] = [];
  const instance = new THREE.Matrix4();
  const matrix = new THREE.Matrix4();
  const box = new THREE.Box3();
  const vertex = new THREE.Vector3();
  world.root.traverse((object) => {
    if (!(object instanceof THREE.Mesh) || object.userData.isInkOutline === true || isPassable(object)) return;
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
      const floor = Math.min(-0.36, world.floorYAt((box.min.x + box.max.x) / 2, (box.min.z + box.max.z) / 2));
      if (box.max.y < floor + BODY_SLAB.from || box.min.y > 6) continue;
      const positions = new Float32Array(position.count * 3);
      for (let v = 0; v < position.count; v += 1) {
        vertex.fromBufferAttribute(position, v).applyMatrix4(matrix).toArray(positions, v * 3);
      }
      grid.addTriangles(positions, index, world.floorYAt, owner);
    }
  });
  return { grid, names, distance: grid.distanceTo((i) => grid.owner[i]! >= 0) };
}

export function toWorldDistance(layoutDistance: number): number {
  return layoutDistance * WORLD_SCALE;
}
