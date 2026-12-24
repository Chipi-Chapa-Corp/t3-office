import { globSync } from "node:fs";
import path from "node:path";
import * as THREE from "three";
import { expect, it } from "vitest";
import { bakePack, readModel } from "../../../bake/bakeModels.ts";
import { MODEL_PACKS, type ModelKey, type PackName } from "./modelKeys.ts";
import { unpackModels } from "./modelPack.ts";

const MODELS_DIR = path.resolve(import.meta.dirname, "../../../public/models");

function describeMaterial(material: THREE.Material): unknown {
  const { uuid: _uuid, metadata: _metadata, ...rest } = material.toJSON() as unknown as Record<string, unknown>;
  return { ...rest, look: material.customProgramCacheKey() };
}

function describeModel(node: THREE.Object3D): unknown {
  return {
    kind: node.type,
    name: node.name,
    matrix: new THREE.Matrix4().compose(node.position, node.quaternion, node.scale).elements,
    userData: node.userData,
    surface: node instanceof THREE.Mesh ? describeMaterial(node.material) : null,
    shape:
      node instanceof THREE.Mesh
        ? Object.fromEntries(
            [...Object.entries<THREE.BufferAttribute>(node.geometry.attributes), ["index", node.geometry.index!] as const].map(([name, attribute]) => [
              name,
              [attribute.itemSize, attribute.normalized, attribute.array.constructor.name, Buffer.from(attribute.array.slice().buffer).toString("base64")],
            ]),
          )
        : null,
    children: node.children.map(describeModel),
  };
}

it.each(Object.keys(MODEL_PACKS) as PackName[])("gives back every %s model exactly as it was packed", async (name) => {
  const pack = await bakePack(name);
  const models = unpackModels(pack.buffer as ArrayBuffer);
  expect([...models.keys()]).toEqual([...MODEL_PACKS[name]]);
  for (const key of MODEL_PACKS[name]) expect(describeModel(models.get(key)!), key).toEqual(describeModel(await readModel(key)));
});

it("packs every model file", () => {
  const files = globSync("**/*.glb", { cwd: MODELS_DIR }).map((file) => file.slice(0, -".glb".length) as ModelKey);
  expect(files.sort()).toEqual(Object.values(MODEL_PACKS).flat().sort());
});
