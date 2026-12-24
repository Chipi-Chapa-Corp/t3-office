import * as THREE from "three";
import { partitionGlass, shopGlass } from "./glass.ts";
import { grassMaterial } from "./grass.ts";
import { kitMaterials } from "./kitBatch.ts";
import { packModel } from "./kitFormat.ts";
import { Kit, KitMesh } from "./kitMesh.ts";
import { surfaceMaterial } from "./surfaces.ts";
import { facadeMaterials } from "./townMesh.ts";

const TILE = new THREE.PlaneGeometry().deleteAttribute("uv");
const PANE = new THREE.PlaneGeometry();

const KIT_CORNER = new Kit(
  packModel("corner", {
    position: new Int16Array(12),
    normal: new Int8Array(12),
    tone: new Uint8Array(12),
    index: new Uint16Array(3),
  }),
);

function kitSwatch(material: THREE.Material): KitMesh {
  const mesh = new KitMesh(KIT_CORNER, 1, material);
  mesh.setColorAt(mesh.addInstance(0), new THREE.Color());
  return mesh;
}

export function createWorldSwatches(): readonly THREE.Object3D[] {
  return [
    ...[surfaceMaterial, ...Object.values(facadeMaterials), grassMaterial, shopGlass].map((material) => new THREE.Mesh(TILE, material)),
    ...[partitionGlass, shopGlass].map((material) => new THREE.InstancedMesh(PANE, material, 1)),
    ...Object.values(kitMaterials).map(kitSwatch),
  ];
}
