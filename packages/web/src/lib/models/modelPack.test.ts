import { globSync } from "node:fs";
import path from "node:path";
import * as THREE from "three";
import { expect, it } from "vitest";
import { bakePack, readModel } from "../../../bake/bakeModels.ts";
import { MODEL_PACKS, type ModelKey, type PackName } from "./modelKeys.ts";
import { unpackModels } from "./modelPack.ts";

const MODELS_DIR = path.resolve(import.meta.dirname, "../../../public/models");

const ROUNDED = ["position", "normal"];
const MOST_MOVED = 0.0001;
const MOST_TURNED = THREE.MathUtils.degToRad(1);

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
              [attribute.itemSize, attribute.normalized, attribute.array.constructor.name, ROUNDED.includes(name) ? attribute.count : Buffer.from(attribute.array.slice().buffer).toString("base64")],
            ]),
          )
        : null,
    children: node.children.map(describeModel),
  };
}

function meshesOf(model: THREE.Object3D): THREE.Mesh[] {
  model.updateMatrixWorld(true);
  const meshes: THREE.Mesh[] = [];
  model.traverse((node) => {
    if (node instanceof THREE.Mesh) meshes.push(node);
  });
  return meshes;
}

function cornersOf({ geometry, matrixWorld }: THREE.Mesh, name: string, place: (corner: THREE.Vector3, matrix: THREE.Matrix4) => THREE.Vector3): THREE.Vector3[] {
  const attribute = geometry.getAttribute(name);
  return Array.from({ length: attribute.count }, (_, i) => place(new THREE.Vector3().fromBufferAttribute(attribute, i), matrixWorld));
}

function measureRounding(model: THREE.Object3D, source: THREE.Object3D): { readonly moved: number; readonly turned: number } {
  const sources = meshesOf(source);
  let [moved, turned] = [0, 0];
  meshesOf(model).forEach((mesh, m) => {
    const [places, normals] = [cornersOf(sources[m]!, "position", (at, matrix) => at.applyMatrix4(matrix)), cornersOf(sources[m]!, "normal", (at) => at)];
    cornersOf(mesh, "position", (at, matrix) => at.applyMatrix4(matrix)).forEach((at, i) => (moved = Math.max(moved, at.distanceTo(places[i]!))));
    cornersOf(mesh, "normal", (at) => at).forEach((at, i) => (turned = Math.max(turned, at.angleTo(normals[i]!))));
  });
  return { moved, turned };
}

function findTorn(model: THREE.Object3D, source: THREE.Object3D): number {
  const placeAt = new Map<string, string>();
  let torn = 0;
  const sources = meshesOf(source);
  meshesOf(model).forEach((mesh, m) => {
    const exact = sources[m]!.geometry.getAttribute("position").array;
    const { array } = mesh.geometry.getAttribute("position");
    for (let i = 0; i < array.length; i += 3) {
      const [was, is] = [[...exact.slice(i, i + 3)].join(), [...array.slice(i, i + 3)].join()];
      if ((placeAt.get(was) ?? is) !== is) torn += 1;
      placeAt.set(was, is);
    }
  });
  return torn;
}

it.each(Object.keys(MODEL_PACKS) as PackName[])("gives back every %s model, with corners and normals rounded less than one can see", async (name) => {
  const pack = await bakePack(name);
  const models = unpackModels(pack.buffer as ArrayBuffer);
  expect([...models.keys()]).toEqual([...MODEL_PACKS[name]]);
  for (const key of MODEL_PACKS[name]) {
    const [model, source] = [models.get(key)!, await readModel(key)];
    expect(describeModel(model), key).toEqual(describeModel(source));
    const { moved, turned } = measureRounding(model, source);
    expect(moved, key).toBeLessThan(MOST_MOVED);
    expect(turned, key).toBeLessThan(MOST_TURNED);
    expect(findTorn(model, source), key).toBe(0);
  }
});

it("packs every model file", () => {
  const files = globSync("**/*.glb", { cwd: MODELS_DIR }).map((file) => file.slice(0, -".glb".length) as ModelKey);
  expect(files.sort()).toEqual(Object.values(MODEL_PACKS).flat().sort());
});
