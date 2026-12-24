import * as THREE from "three";
import { MASONRY_UNIT, type Point } from "../../../masonry.ts";
import type { Building } from "../../../plan.ts";
import { Site } from "../../../site.ts";

export const range = (from: number, to: number, step: number): number[] => Array.from({ length: Math.floor((to - from) / step) + 1 }, (_, i) => from + i * step);

export function lookAt(building: Building, ...draw: readonly ((site: Site, building: Building) => void)[]): (from: Point, heading: Point) => number {
  const site = new Site();
  site.clear(0, 0);
  site.open(building, 0);
  for (const part of draw) part(site, building);
  const { position, index } = site.stone.outline();
  const geometry = new THREE.BufferGeometry().setAttribute("position", new THREE.BufferAttribute(position, 4)).setIndex(new THREE.BufferAttribute(index, 1));
  const mesh = new THREE.Mesh(geometry);
  mesh.scale.setScalar(MASONRY_UNIT);
  mesh.updateMatrixWorld();
  return (from, heading) => new THREE.Raycaster(new THREE.Vector3(...from), new THREE.Vector3(...heading)).intersectObject(mesh)[0]?.distance ?? Infinity;
}
