import * as THREE from "three";
import { type Numbers, toColumns, toRows } from "../columns.ts";
import { getMergedPbrMaterial, MergedPbrMaterial } from "./modelShape.ts";
import { foldNormals, restorePositions, roundPositions, stepFor, unfoldNormals } from "./rounded.ts";

const ARRAYS = { Float32Array, Uint32Array, Uint16Array, Int16Array, Uint8Array, Int8Array };
const NODES: Readonly<Record<string, new () => THREE.Object3D>> = { Group: THREE.Group, Object3D: THREE.Object3D };
const MATERIALS = {
  MeshBasicMaterial: THREE.MeshBasicMaterial,
  MeshStandardMaterial: THREE.MeshStandardMaterial,
  MeshPhysicalMaterial: THREE.MeshPhysicalMaterial,
};
const PER_MATERIAL = new Set(["uuid", "version"]);
const TINT = ["color", "aMatProps"] as const;
const TINT_SIZE = 5;
const ROUNDED: readonly string[] = ["position", "normal"];

interface StoredArray {
  readonly type: keyof typeof ARRAYS;
  readonly at: number;
  readonly length: number;
}

interface StoredAttribute {
  readonly values: StoredArray;
  readonly itemSize: number;
  readonly normalized: boolean;
}

interface StoredGeometry {
  readonly positions: StoredArray;
  readonly normals: StoredArray;
  readonly attributes: Readonly<Record<string, StoredAttribute>>;
  readonly tints: { readonly palette: StoredArray; readonly picks: StoredArray } | null;
  readonly index: StoredArray | null;
  readonly center: THREE.Vector3Tuple;
  readonly radius: number;
}

type StoredMaterial =
  | { readonly type: "merged"; readonly side: THREE.Side; readonly flatShading: boolean }
  | {
      readonly type: keyof typeof MATERIALS;
      readonly plain: Readonly<Record<string, number | string | boolean>>;
      readonly colors: Readonly<Record<string, THREE.Vector3Tuple>>;
    };

interface StoredNode {
  readonly type: string;
  readonly name: string;
  readonly position: THREE.Vector3Tuple;
  readonly quaternion: readonly [number, number, number, number];
  readonly scale: THREE.Vector3Tuple;
  readonly userData: Record<string, unknown>;
  readonly mesh: { readonly geometry: StoredGeometry; readonly material: number } | null;
  readonly children: readonly StoredNode[];
}

interface StoredModel {
  readonly step: number;
  readonly root: StoredNode;
}

interface Contents {
  readonly materials: readonly StoredMaterial[];
  readonly models: Readonly<Record<string, StoredModel>>;
}

function reachOf(root: THREE.Object3D): number {
  let reach = 0;
  root.traverse((node) => {
    if (node instanceof THREE.Mesh) for (const value of node.geometry.getAttribute("position").array) reach = Math.max(reach, Math.abs(value));
  });
  return reach;
}

function readTint(geometry: THREE.BufferGeometry, vertex: number): number[] {
  return TINT.flatMap((name) => {
    const attribute = geometry.getAttribute(name);
    return Array.from({ length: attribute.itemSize }, (_, component) => attribute.getComponent(vertex, component));
  });
}

function storeMaterial(material: THREE.Material): StoredMaterial {
  if (material instanceof MergedPbrMaterial) return { type: "merged", side: material.side, flatShading: material.flatShading };
  const type = material.type as keyof typeof MATERIALS;
  const values = Object.entries(material);
  const defaults = Object.fromEntries(Object.entries(new MATERIALS[type]()));
  return {
    type,
    plain: Object.fromEntries(
      values.filter(([key, value]) => ["number", "string", "boolean"].includes(typeof value) && value !== defaults[key] && !PER_MATERIAL.has(key)),
    ),
    colors: Object.fromEntries(values.filter(([, value]) => value instanceof THREE.Color).map(([key, value]) => [key, value.toArray()])),
  };
}

export function packModels(models: ReadonlyMap<string, THREE.Group>): Uint8Array {
  const chunks: Uint8Array[] = [];
  const materials: THREE.Material[] = [];
  let end = 0;

  const storeArray = (rows: Numbers, width: number): StoredArray => {
    const values = toColumns(rows, width);
    const stored = { type: values.constructor.name as keyof typeof ARRAYS, at: end, length: values.length };
    const bytes = new Uint8Array(Math.ceil(values.byteLength / 4) * 4);
    bytes.set(new Uint8Array(values.buffer, values.byteOffset, values.byteLength));
    chunks.push(bytes);
    end += bytes.length;
    return stored;
  };

  const storeTints = (geometry: THREE.BufferGeometry): StoredGeometry["tints"] => {
    const palette = new Map<string, number>();
    const picks = Array.from({ length: geometry.getAttribute("position").count }, (_, vertex) => {
      const tint = readTint(geometry, vertex).join();
      if (!palette.has(tint)) palette.set(tint, palette.size);
      return palette.get(tint)!;
    });
    return {
      palette: storeArray(Float32Array.from([...palette.keys()].flatMap((tint) => tint.split(",").map(Number))), TINT_SIZE),
      picks: storeArray(Uint16Array.from(picks), 1),
    };
  };

  const storeGeometry = (geometry: THREE.BufferGeometry, step: number): StoredGeometry => {
    const isTinted = TINT.every((name) => geometry.hasAttribute(name));
    const attributes = Object.entries(geometry.attributes).filter(([name]) => !ROUNDED.includes(name) && (!isTinted || !(TINT as readonly string[]).includes(name)));
    geometry.computeBoundingSphere();
    const { center, radius } = geometry.boundingSphere!;
    return {
      positions: storeArray(roundPositions(geometry.getAttribute("position").array as Float32Array, step), 3),
      normals: storeArray(foldNormals(geometry.getAttribute("normal").array as Float32Array), 2),
      attributes: Object.fromEntries(
        attributes.map(([name, { array, itemSize, normalized }]) => [name, { values: storeArray(array as Numbers, itemSize), itemSize, normalized }]),
      ),
      tints: isTinted ? storeTints(geometry) : null,
      index: geometry.index && storeArray(geometry.index.array as Numbers, 1),
      center: center.toArray(),
      radius,
    };
  };

  const storeNode = (node: THREE.Object3D, step: number): StoredNode => ({
    type: node.type,
    name: node.name,
    position: node.position.toArray(),
    quaternion: [node.quaternion.x, node.quaternion.y, node.quaternion.z, node.quaternion.w],
    scale: node.scale.toArray(),
    userData: node.userData,
    mesh:
      node instanceof THREE.Mesh
        ? {
            geometry: storeGeometry(node.geometry, step),
            material: materials.includes(node.material) ? materials.indexOf(node.material) : materials.push(node.material) - 1,
          }
        : null,
    children: node.children.map((child) => storeNode(child, step)),
  });

  const storeModel = (root: THREE.Group): StoredModel => {
    const step = stepFor(reachOf(root));
    return { step, root: storeNode(root, step) };
  };

  const stored = Object.fromEntries([...models].map(([key, root]) => [key, storeModel(root)]));
  const contents: Contents = { materials: materials.map(storeMaterial), models: stored };
  const header = new TextEncoder().encode(JSON.stringify(contents));
  const start = 4 + Math.ceil(header.length / 4) * 4;
  const pack = new Uint8Array(start + end);
  new DataView(pack.buffer).setUint32(0, header.length, true);
  pack.set(header, 4);
  let at = start;
  for (const chunk of chunks) {
    pack.set(chunk, at);
    at += chunk.length;
  }
  return pack;
}

function restoreMaterial(stored: StoredMaterial): THREE.Material {
  if (stored.type === "merged") return getMergedPbrMaterial(stored.side, stored.flatShading);
  const material = Object.assign(new MATERIALS[stored.type](), stored.plain);
  for (const [key, color] of Object.entries(stored.colors)) Object.assign(material, { [key]: new THREE.Color().fromArray(color) });
  return material;
}

export function unpackModels(pack: ArrayBuffer): Map<string, THREE.Group> {
  const headerLength = new DataView(pack).getUint32(0, true);
  const contents = JSON.parse(new TextDecoder().decode(new Uint8Array(pack, 4, headerLength))) as Contents;
  const start = 4 + Math.ceil(headerLength / 4) * 4;
  const materials = contents.materials.map(restoreMaterial);

  const findColumns = ({ type, at, length }: StoredArray): Numbers => new ARRAYS[type](pack, start + at, length);
  const restoreArray = (stored: StoredArray, width: number): Numbers => toRows(findColumns(stored), width);

  const restoreGeometry = ({ positions, normals, attributes, tints, index, center, radius }: StoredGeometry, step: number): THREE.BufferGeometry => {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(restorePositions(findColumns(positions) as Int16Array, step), 3));
    geometry.setAttribute("normal", new THREE.BufferAttribute(unfoldNormals(findColumns(normals) as Int8Array), 3));
    for (const [name, { values, itemSize, normalized }] of Object.entries(attributes)) {
      geometry.setAttribute(name, new THREE.BufferAttribute(restoreArray(values, itemSize), itemSize, normalized));
    }
    if (tints) {
      const palette = restoreArray(tints.palette, TINT_SIZE);
      const picks = restoreArray(tints.picks, 1);
      const colors = new Float32Array(picks.length * 3);
      const properties = new Float32Array(picks.length * 2);
      for (let vertex = 0; vertex < picks.length; vertex += 1) {
        const tint = picks[vertex]! * TINT_SIZE;
        colors[vertex * 3] = palette[tint]!;
        colors[vertex * 3 + 1] = palette[tint + 1]!;
        colors[vertex * 3 + 2] = palette[tint + 2]!;
        properties[vertex * 2] = palette[tint + 3]!;
        properties[vertex * 2 + 1] = palette[tint + 4]!;
      }
      geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
      geometry.setAttribute("aMatProps", new THREE.BufferAttribute(properties, 2));
    }
    if (index) geometry.setIndex(new THREE.BufferAttribute(restoreArray(index, 1), 1));
    geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(...center), radius);
    return geometry;
  };

  const restoreNode = (stored: StoredNode, step: number): THREE.Object3D => {
    const node = stored.mesh ? new THREE.Mesh(restoreGeometry(stored.mesh.geometry, step), materials[stored.mesh.material]) : new NODES[stored.type]!();
    node.name = stored.name;
    node.position.fromArray(stored.position);
    node.quaternion.fromArray(stored.quaternion);
    node.scale.fromArray(stored.scale);
    node.userData = stored.userData;
    for (const child of stored.children) node.add(restoreNode(child, step));
    return node;
  };

  return new Map(Object.entries(contents.models).map(([key, { step, root }]) => [key, restoreNode(root, step) as THREE.Group]));
}
