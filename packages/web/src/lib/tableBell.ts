import type { PlacedFurniture } from "@t3-office/protocol";
import * as THREE from "three";
import { toWorldX, toWorldZ } from "./office3dBuilder.ts";

const SIZE = 1.35;
const HALF_HEIGHT = 0.065;
const TOUCH = 0.16;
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

function turnOnLathe(outline: readonly (readonly [number, number])[]): THREE.LatheGeometry {
  return new THREE.LatheGeometry(outline.map(([radius, y]) => new THREE.Vector2(radius * SIZE, y * SIZE)), 20);
}

const PARTS = [
  { geometry: turnOnLathe(FOOT), material: new THREE.MeshStandardMaterial({ color: 0x2b1d16, roughness: 0.6 }) },
  { geometry: turnOnLathe(DOME), material: new THREE.MeshStandardMaterial({ color: 0xdfe6ec, roughness: 0.3, metalness: 0.4 }) },
];

const SPOT = { x: 0, z: -0.74 };
const fromAbove = new THREE.Raycaster(new THREE.Vector3(SPOT.x, 3, SPOT.z), new THREE.Vector3(0, -1, 0));
const middle = new THREE.Vector3();

function findTableTop(table: THREE.Object3D): number {
  table.updateMatrixWorld(true);
  const [surface] = fromAbove.intersectObject(table, true);
  return surface!.point.y;
}

export function putBellOn(table: THREE.Object3D): void {
  const bell = new THREE.Group();
  bell.name = "TableBell";
  bell.position.set(SPOT.x, findTableTop(table), SPOT.z);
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
  return furniture.find(({ kind, x, y, rotation }) => {
    if (kind !== "meeting_table") return false;
    middle.x = toWorldX(x) + SPOT.x * Math.cos(rotation) + SPOT.z * Math.sin(rotation);
    middle.z = toWorldZ(y) - SPOT.x * Math.sin(rotation) + SPOT.z * Math.cos(rotation);
    return ray.distanceSqToPoint(middle) < TOUCH ** 2;
  });
}
