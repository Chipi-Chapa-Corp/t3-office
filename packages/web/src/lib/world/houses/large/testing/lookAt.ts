import * as THREE from "three";
import { MASONRY_UNIT, type Point } from "../../../masonry.ts";
import type { Building } from "../../../plan.ts";
import { Site } from "../../../site.ts";

const CORNERS = 4 * 4;
const TOGETHER = 64;

export const range = (from: number, to: number, step: number): number[] => Array.from({ length: Math.floor((to - from) / step) + 1 }, (_, i) => from + i * step);

export function lookAt(building: Building, ...draw: readonly ((site: Site, building: Building) => void)[]): (from: Point, heading: Point) => number {
  const site = new Site();
  site.clear(0, 0);
  site.open(building, 0);
  for (const part of draw) part(site, building);
  const { position, index } = site.stone.outline();
  const shell = new THREE.Group();
  shell.scale.setScalar(MASONRY_UNIT);
  for (let quad = 0; quad * CORNERS < position.length; quad += TOGETHER) {
    const corners = position.subarray(quad * CORNERS, (quad + TOGETHER) * CORNERS);
    const geometry = new THREE.BufferGeometry().setAttribute("position", new THREE.BufferAttribute(corners, 4));
    shell.add(new THREE.Mesh(geometry.setIndex(new THREE.BufferAttribute(index.slice(0, (corners.length / CORNERS) * 6), 1))));
  }
  shell.updateMatrixWorld();
  return (from, heading) => new THREE.Raycaster(new THREE.Vector3(...from), new THREE.Vector3(...heading)).intersectObject(shell)[0]?.distance ?? Infinity;
}
