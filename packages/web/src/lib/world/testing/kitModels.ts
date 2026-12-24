import * as THREE from "three";
import { LEVEL_SUFFIXES, type PackedGeometry } from "../kitFormat.ts";
import { buildModel } from "../kitTape.ts";
import { type Workshop, WORKSHOPS } from "../workshop.ts";

export type KitModels = ReadonlyMap<string, THREE.BufferGeometry>;

export function wrapGeometry({ position, normal, tone, index }: PackedGeometry): THREE.BufferGeometry {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(position, 4, true));
  geometry.setAttribute("facing", new THREE.BufferAttribute(normal, 4, true));
  geometry.setAttribute("tone", new THREE.BufferAttribute(tone, 4, true));
  return geometry.setIndex(new THREE.BufferAttribute(index, 1));
}

export function carveGeometries(): KitModels {
  return new Map(
    (Object.keys(WORKSHOPS) as Workshop[])
      .flatMap((workshop) => WORKSHOPS[workshop]())
      .map(([name, model]) => [name, buildModel(model)] as const)
      .flatMap(([name, model]) => [
        [name, wrapGeometry(model)] as const,
        ...(model.levels ?? []).map(({ vertices, corners }, i) => {
          const [position, normal, tone] = [model.position.subarray(0, vertices * 4), model.normal.subarray(0, vertices * 4), model.tone.subarray(0, vertices * 4)];
          return [name + LEVEL_SUFFIXES[i], wrapGeometry({ position, normal, tone, index: model.index.subarray(0, corners) })] as const;
        }),
      ]),
  );
}
