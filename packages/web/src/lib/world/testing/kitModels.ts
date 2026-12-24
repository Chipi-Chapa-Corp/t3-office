import * as THREE from "three";
import { type Workshop, WORKSHOPS } from "../workshop.ts";

export type KitModels = ReadonlyMap<string, THREE.BufferGeometry>;

export function carveGeometries(): KitModels {
  return new Map(
    (Object.keys(WORKSHOPS) as Workshop[]).flatMap((workshop) => WORKSHOPS[workshop]()).map(([name, { position, normal, tone, index }]) => {
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute("position", new THREE.BufferAttribute(position, 4, true));
      geometry.setAttribute("normal", new THREE.BufferAttribute(normal, 4, true));
      geometry.setAttribute("tone", new THREE.BufferAttribute(tone, 4, true));
      return [name, geometry.setIndex(new THREE.BufferAttribute(index, 1))];
    }),
  );
}
