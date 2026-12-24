import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { KINDS } from "../../things/catalog.ts";
import { AT_REST, type ThingSpec } from "../../things/thing.ts";
import { carveCellar } from "../cellar/cellarProps.ts";
import { carveHallway } from "../houses/open/hallwayProps.ts";
import { joinKits, KIT_UNIT, LEVEL_SUFFIXES, type PackedGeometry, type PackedKit } from "../kitFormat.ts";
import { CARVED_ON_APPROACH, carveOnApproach, packModels, type Workshop, WORKSHOPS } from "../workshop.ts";

export type KitModels = ReadonlyMap<string, THREE.BufferGeometry>;

export function wrapGeometry({ position, normal, tone, index }: PackedGeometry): THREE.BufferGeometry {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(position, 4, true));
  geometry.setAttribute("facing", new THREE.BufferAttribute(normal, 4, true));
  geometry.setAttribute("tone", new THREE.BufferAttribute(tone, 4, true));
  return geometry.setIndex(new THREE.BufferAttribute(index, 1));
}

function assemble(parts: KitModels, { pieces }: ThingSpec): THREE.BufferGeometry {
  const toKit = new THREE.Matrix4().makeScale(1 / KIT_UNIT, 1 / KIT_UNIT, 1 / KIT_UNIT);
  const fromKit = toKit.clone().invert();
  return mergeGeometries(pieces(AT_REST).flatMap(({ asset, matrix }) => (matrix ? [parts.get(asset)!.clone().applyMatrix4(toKit.clone().multiply(matrix).multiply(fromKit))] : [])));
}

const carveEverything = (): [string, PackedGeometry][] => [...(Object.keys(WORKSHOPS) as Workshop[]).flatMap((workshop) => WORKSHOPS[workshop]()), ...carveOnApproach([...CARVED_ON_APPROACH])];

export const openEverything = (): PackedKit => joinKits(packModels(carveEverything()));

export function carveGeometries(): KitModels {
  const carved = new Map(
    carveEverything()
      .concat(carveCellar(), carveHallway())
      .flatMap(([name, model]) => [
        [name, wrapGeometry(model)] as const,
        ...(model.levels ?? []).map(({ vertices, corners }, i) => {
          const [position, normal, tone] = [model.position.subarray(0, vertices * 4), model.normal.subarray(0, vertices * 4), model.tone.subarray(0, vertices * 4)];
          return [name + LEVEL_SUFFIXES[i], wrapGeometry({ position, normal, tone, index: model.index.subarray(0, corners) })] as const;
        }),
      ]),
  );
  const drawnInPieces = Object.values(KINDS).filter(({ model }) => !carved.has(model));
  return new Map([...carved, ...drawnInPieces.map((spec) => [spec.model, assemble(carved, spec)] as const)]);
}
