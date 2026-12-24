import * as THREE from "three";
import { partitionGlass, shopGlass } from "./glass.ts";
import { grassMaterial } from "./grass.ts";
import { kitMaterials } from "./kitBatch.ts";
import { surfaceMaterial } from "./surfaces.ts";
import { facadeMaterial } from "./townMesh.ts";

const TILE = new THREE.PlaneGeometry().deleteAttribute("uv");
const PANE = new THREE.PlaneGeometry();

function kitSwatch(material: THREE.Material): THREE.BatchedMesh {
  const mesh = new THREE.BatchedMesh(1, TILE.attributes.position!.count, TILE.index!.count, material);
  mesh.setColorAt(mesh.addInstance(mesh.addGeometry(TILE)), new THREE.Color());
  return mesh;
}

export function createWorldSwatches(): readonly THREE.Object3D[] {
  return [
    ...[surfaceMaterial, facadeMaterial, grassMaterial, shopGlass].map((material) => new THREE.Mesh(TILE, material)),
    ...[partitionGlass, shopGlass].map((material) => new THREE.InstancedMesh(PANE, material, 1)),
    ...Object.values(kitMaterials).map(kitSwatch),
  ];
}
