import type { PlacedFurniture } from "@t3-office/protocol";
import * as THREE from "three";
import { toWorldX, toWorldZ } from "./office3dBuilder.ts";

const HALF_HEIGHT = 0.05;
const TOUCH = 0.12;
const DOME = [
  [0.075, 0.018],
  [0.074, 0.032],
  [0.066, 0.052],
  [0.05, 0.068],
  [0.026, 0.078],
  [0.012, 0.081],
  [0.012, 0.092],
  [0, 0.095],
] as const;
const FOOT = [
  [0, 0],
  [0.088, 0],
  [0.088, 0.01],
  [0.078, 0.018],
  [0, 0.018],
] as const;
const MIDDLE = 0.2;

function turnOnLathe(outline: readonly (readonly [number, number])[]): THREE.LatheGeometry {
  return new THREE.LatheGeometry(outline.map(([radius, y]) => new THREE.Vector2(radius, y)), 20);
}

const PARTS = [
  { geometry: turnOnLathe(FOOT), material: new THREE.MeshStandardMaterial({ color: 0x2b1d16, roughness: 0.6 }) },
  { geometry: turnOnLathe(DOME), material: new THREE.MeshStandardMaterial({ color: 0xe0a63a, roughness: 0.3, metalness: 0.4 }) },
];

const middle = new THREE.Vector3();

function findTopInMiddle(table: THREE.Object3D): number {
  const point = new THREE.Vector3();
  let top = 0;
  table.updateMatrixWorld(true);
  table.traverse((part) => {
    if (!(part instanceof THREE.Mesh)) return;
    const position = part.geometry.getAttribute("position");
    for (let i = 0; i < position.count; i += 1) {
      point.fromBufferAttribute(position, i).applyMatrix4(part.matrixWorld);
      if (Math.hypot(point.x, point.z) < MIDDLE) top = Math.max(top, point.y);
    }
  });
  return top;
}

export function putBellOn(table: THREE.Object3D): void {
  const bell = new THREE.Group();
  bell.name = "TableBell";
  bell.position.y = findTopInMiddle(table);
  middle.y = bell.position.y + HALF_HEIGHT;
  for (const { geometry, material } of PARTS) {
    const part = new THREE.Mesh(geometry, material);
    part.userData.sharedGeometry = true;
    part.userData.sharedMaterial = true;
    part.castShadow = true;
    bell.add(part);
  }
  table.add(bell);
}

export function findBellOn(ray: THREE.Ray, furniture: readonly PlacedFurniture[]): PlacedFurniture | undefined {
  return furniture.find(({ kind, x, y }) => {
    if (kind !== "meeting_table") return false;
    return ray.distanceSqToPoint(middle.setX(toWorldX(x)).setZ(toWorldZ(y))) < TOUCH ** 2;
  });
}
