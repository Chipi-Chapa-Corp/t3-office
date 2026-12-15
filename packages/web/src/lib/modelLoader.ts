import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { FurnitureKind } from "@t3-office/protocol";
import { withBasePath } from "./appUrl.ts";

declare const __ASSET_VERSION__: string | undefined;
const ASSET_QUERY = typeof __ASSET_VERSION__ === "string" && __ASSET_VERSION__.length > 0 ? `?v=${__ASSET_VERSION__}` : "";

export type ModelKey =
  | "player"
  | "janitor"
  | "vakhter_booth"
  | "agent-claude"
  | "agent-codex"
  | "agent-gemini"
  | "agent-generic"
  | "desk"
  | "monitor"
  | "ergo-chair"
  | `furniture/${FurnitureKind}`
  | "janitor/bed"
  | "janitor/nightstand"
  | "janitor/supply_shelf"
  | "janitor/mop_held"
  | "vehicles/skateboard"
  | "vehicles/scooter"
  | "vehicles/rollerblade_left"
  | "vehicles/rollerblade_right"
  | "skatepark/park_arch"
  | "skatepark/moss_boulder"
  | "skatepark/grind_rail"
  | "skatepark/quarter_pipe"
  | "skatepark/launch_kicker"
  | "skatepark/funbox"
  | "skatepark/spine_ramp"
  | "exterior/tree_oak"
  | "exterior/tree_pine"
  | "exterior/bush"
  | "exterior/car"
  | "exterior/bench"
  | "exterior/lamp_post"
  | "exterior/fountain"
  | "exterior/pergola"
  | "exterior/planter";

const ALL_MODEL_KEYS: readonly ModelKey[] = [
  "player",
  "janitor",
  "vakhter_booth",
  "agent-claude",
  "agent-codex",
  "agent-gemini",
  "agent-generic",
  "desk",
  "monitor",
  "ergo-chair",
  "furniture/sofa",
  "furniture/armchair",
  "furniture/beanbag",
  "furniture/lounge_bench",
  "furniture/meeting_table",
  "furniture/coffee_table",
  "furniture/bookshelf",
  "furniture/plant",
  "furniture/espresso_bar",
  "furniture/arcade",
  "furniture/slot_machine",
  "furniture/floor_lamp",
  "furniture/table_lamp",
  "furniture/neon_sign",
  "furniture/jukebox",
  "furniture/whiteboard",
  "furniture/ping_pong",
  "furniture/aquarium",
  "furniture/fireplace",
  "furniture/chess_table",
  "furniture/vending_machine",
  "furniture/synth_station",
  "furniture/spray_rack",
  "furniture/ride_rack",
  "furniture/mop_bucket",
  "janitor/bed",
  "janitor/nightstand",
  "janitor/supply_shelf",
  "janitor/mop_held",
  "vehicles/skateboard",
  "vehicles/scooter",
  "vehicles/rollerblade_left",
  "vehicles/rollerblade_right",
  "skatepark/park_arch",
  "skatepark/moss_boulder",
  "skatepark/grind_rail",
  "skatepark/quarter_pipe",
  "skatepark/launch_kicker",
  "skatepark/funbox",
  "skatepark/spine_ramp",
  "exterior/tree_oak",
  "exterior/tree_pine",
  "exterior/bush",
  "exterior/car",
  "exterior/bench",
  "exterior/lamp_post",
  "exterior/fountain",
  "exterior/pergola",
  "exterior/planter",
];

export interface ModelLoadProgress {
  readonly loaded: number;
  readonly total: number;
  readonly done: boolean;
}

const PRESERVED_NODE_NAMES: ReadonlySet<string> = new Set([
  "BodyPivot",
  "HeadPivot",
  "Mouth",
  "LeftLegPivot",
  "RightLegPivot",
  "LeftKneePivot",
  "RightKneePivot",
  "LeftArmPivot",
  "RightArmPivot",
  "LeftElbowPivot",
  "RightElbowPivot",
  "LeftHandAttach",
  "RightHandAttach",
  "EmblemPivot",
  "Wheel_FL",
  "Wheel_FR",
  "Wheel_RL",
  "Wheel_RR",
  "Wheel_F",
  "Wheel_R",
  "LeftGrip",
  "RightGrip",
  "BucketMop",
  "LeverPivot",
  "Reel_0",
  "Reel_1",
  "Reel_2",
  "Flame_0",
  "Flame_1",
  "Flame_2",
  "Fish_0",
  "Fish_1",
  "Fish_2",
  "VinylDisc",
  "PingPongBall",
  "ChessPiece",
]);

const DYNAMIC_MATERIAL_KEYWORDS: readonly string[] = [
  "hoodiemat",
  "carpaintmat",
  "monitorscreenmat",
  "water",
  "pergolabulb",
  "lanternbulb",
  "lanternglass",
  "lampshadeglowmat",
  "neonglowmat",
  "marqueemat",
  "jukeboxglowmat",
  "arcadescreenmat",
  "aquariumglowmat",
  "fireplaceglowmat",
  "vendingglowmat",
  "synthglowmat",
  "foliagecard",
];

class MergedPbrMaterial extends THREE.MeshStandardMaterial {
  constructor(parameters?: THREE.MeshStandardMaterialParameters) {
    super({
      color: 0xffffff,
      vertexColors: true,
      roughness: 1,
      metalness: 1,
      ...parameters,
    });
    this.customProgramCacheKey = () => "merged_pbr_v1";
    this.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader
        .replace(
          "#include <common>",
          `#include <common>
attribute vec2 aMatProps;
varying vec2 vMatProps;`,
        )
        .replace(
          "#include <begin_vertex>",
          `#include <begin_vertex>
vMatProps = aMatProps;`,
        );
      shader.fragmentShader = shader.fragmentShader
        .replace(
          "#include <common>",
          `#include <common>
varying vec2 vMatProps;`,
        )
        .replace(
          "#include <roughnessmap_fragment>",
          `#include <roughnessmap_fragment>
roughnessFactor *= vMatProps.x;`,
        )
        .replace(
          "#include <metalnessmap_fragment>",
          `#include <metalnessmap_fragment>
metalnessFactor *= vMatProps.y;`,
        );
    };
  }

  override clone(): this {
    return new MergedPbrMaterial().copy(this) as this;
  }
}

const mergedPbrMatCache = new Map<string, MergedPbrMaterial>();

function getMergedPbrMaterial(side: THREE.Side, flatShading: boolean): MergedPbrMaterial {
  const key = `${side}:${flatShading ? 1 : 0}`;
  const existing = mergedPbrMatCache.get(key);
  if (existing) return existing;
  const mat = new MergedPbrMaterial({ side, flatShading });
  mergedPbrMatCache.set(key, mat);
  return mat;
}

function isMaterialMergeable(mat: THREE.Material): mat is THREE.MeshStandardMaterial {
  if (!(mat instanceof THREE.MeshStandardMaterial)) return false;
  if (
    mat.map ||
    mat.normalMap ||
    mat.roughnessMap ||
    mat.metalnessMap ||
    mat.emissiveMap ||
    mat.alphaMap ||
    mat.aoMap ||
    mat.bumpMap
  ) {
    return false;
  }
  if (mat.transparent || mat.opacity < 0.999 || mat.alphaTest > 0) return false;
  if (
    mat.emissiveIntensity > 0 &&
    (mat.emissive.r > 0.001 || mat.emissive.g > 0.001 || mat.emissive.b > 0.001)
  ) {
    return false;
  }
  const lower = mat.name.toLowerCase();
  for (let i = 0; i < DYNAMIC_MATERIAL_KEYWORDS.length; i += 1) {
    if (lower.includes(DYNAMIC_MATERIAL_KEYWORDS[i]!)) return false;
  }
  return true;
}

const mergeInvRootMat = new THREE.Matrix4();
const mergeRelMat = new THREE.Matrix4();

function mergeSubtreeStaticMeshes(subtreeRoot: THREE.Object3D): void {
  const mergeable: Array<{ readonly mesh: THREE.Mesh; readonly mat: THREE.MeshStandardMaterial }> = [];
  const childRoots: THREE.Object3D[] = [];

  const walk = (node: THREE.Object3D) => {
    for (let i = 0; i < node.children.length; i += 1) {
      const child = node.children[i]!;
      if (child.name && PRESERVED_NODE_NAMES.has(child.name)) {
        childRoots.push(child);
        continue;
      }
      if (
        child instanceof THREE.Mesh &&
        !(child instanceof THREE.SkinnedMesh) &&
        !Array.isArray(child.material) &&
        child.geometry &&
        child.geometry.attributes.position &&
        child.geometry.attributes.normal &&
        isMaterialMergeable(child.material)
      ) {
        mergeable.push({ mesh: child, mat: child.material });
      }
      walk(child);
    }
  };
  walk(subtreeRoot);

  const buckets = new Map<
    string,
    {
      readonly side: THREE.Side;
      readonly flatShading: boolean;
      readonly items: Array<{ readonly mesh: THREE.Mesh; readonly mat: THREE.MeshStandardMaterial }>;
    }
  >();

  for (let i = 0; i < mergeable.length; i += 1) {
    const entry = mergeable[i]!;
    const key = `${entry.mat.side}:${entry.mat.flatShading ? 1 : 0}`;
    let bucket = buckets.get(key);
    if (!bucket) {
      bucket = { side: entry.mat.side, flatShading: entry.mat.flatShading, items: [] };
      buckets.set(key, bucket);
    }
    bucket.items.push(entry);
  }

  mergeInvRootMat.copy(subtreeRoot.matrixWorld).invert();

  for (const bucket of buckets.values()) {
    if (bucket.items.length < 2) continue;

    let allIndexed = true;
    for (let i = 0; i < bucket.items.length; i += 1) {
      if (!bucket.items[i]!.mesh.geometry.index) {
        allIndexed = false;
        break;
      }
    }

    const prepared: THREE.BufferGeometry[] = [];
    for (let i = 0; i < bucket.items.length; i += 1) {
      const { mesh, mat } = bucket.items[i]!;
      const src = mesh.geometry;
      const g = allIndexed ? src.clone() : src.index ? src.toNonIndexed() : src.clone();

      for (const attrName of Object.keys(g.attributes)) {
        if (attrName !== "position" && attrName !== "normal" && attrName !== "color") {
          g.deleteAttribute(attrName);
        }
      }

      mergeRelMat.multiplyMatrices(mergeInvRootMat, mesh.matrixWorld);
      g.applyMatrix4(mergeRelMat);

      const count = g.attributes.position!.count;
      const existingColor = g.attributes.color;
      const colors = new Float32Array(count * 3);
      const cr = mat.color.r;
      const cg = mat.color.g;
      const cb = mat.color.b;
      if (existingColor) {
        for (let v = 0; v < count; v += 1) {
          colors[v * 3] = existingColor.getX(v) * cr;
          colors[v * 3 + 1] = existingColor.getY(v) * cg;
          colors[v * 3 + 2] = existingColor.getZ(v) * cb;
        }
      } else {
        for (let v = 0; v < count; v += 1) {
          colors[v * 3] = cr;
          colors[v * 3 + 1] = cg;
          colors[v * 3 + 2] = cb;
        }
      }
      g.setAttribute("color", new THREE.BufferAttribute(colors, 3));

      const props = new Float32Array(count * 2);
      const rough = mat.roughness;
      const metal = mat.metalness;
      for (let v = 0; v < count; v += 1) {
        props[v * 2] = rough;
        props[v * 2 + 1] = metal;
      }
      g.setAttribute("aMatProps", new THREE.BufferAttribute(props, 2));
      prepared.push(g);
    }

    const mergedGeo = mergeGeometries(prepared, false);
    for (let i = 0; i < prepared.length; i += 1) {
      prepared[i]!.dispose();
    }
    if (!mergedGeo) continue;

    mergedGeo.computeBoundingSphere();
    const mergedMesh = new THREE.Mesh(
      mergedGeo,
      getMergedPbrMaterial(bucket.side, bucket.flatShading),
    );
    mergedMesh.castShadow = true;
    mergedMesh.receiveShadow = true;
    mergedMesh.userData.sharedGeometry = true;
    mergedMesh.userData.sharedMaterial = true;

    for (let i = 0; i < bucket.items.length; i += 1) {
      const m = bucket.items[i]!.mesh;
      const parent = m.parent;
      if (parent) {
        parent.remove(m);
      }
      m.geometry.dispose();
    }

    subtreeRoot.add(mergedMesh);
  }

  for (let i = 0; i < childRoots.length; i += 1) {
    mergeSubtreeStaticMeshes(childRoots[i]!);
  }
}

export interface PrototypePart {
  readonly geo: THREE.BufferGeometry;
  readonly mat: THREE.Material | THREE.Material[];
  readonly localMatrix: THREE.Matrix4;
  readonly materialNameLower: string;
}

const loader = new GLTFLoader();
const prototypeCache = new Map<ModelKey, THREE.Group>();
const prototypePartsCache = new Map<ModelKey, readonly PrototypePart[]>();
const listeners = new Set<() => void>();
const progressListeners = new Set<(progress: ModelLoadProgress) => void>();
let preloadPromise: Promise<void> | null = null;
let loadedCount = 0;
let settledCount = 0;
let preloadDone = false;
let progressSnapshot: ModelLoadProgress = {
  loaded: 0,
  total: ALL_MODEL_KEYS.length,
  done: false,
};

function emitProgress(done: boolean): void {
  progressSnapshot = {
    loaded: settledCount,
    total: ALL_MODEL_KEYS.length,
    done,
  };
  for (const cb of progressListeners) {
    cb(progressSnapshot);
  }
}

function calibratePbrMaterial(mat: THREE.Material): void {
  if (!(mat instanceof THREE.MeshStandardMaterial)) return;
  const isFoliageCard = mat.name.includes("FoliageCard") || mat.alphaTest > 0;
  if (isFoliageCard) {
    mat.alphaTest = 0.42;
    mat.transparent = false;
    mat.depthWrite = true;
    mat.side = THREE.DoubleSide;
    mat.roughness = 0.88;
    mat.metalness = 0;
  } else {
    if (mat.normalMap) {
      mat.normalScale.set(
        Math.min(0.62, Math.abs(mat.normalScale.x) * 0.62),
        Math.min(0.62, Math.abs(mat.normalScale.y) * 0.62),
      );
    }
    if (mat.emissiveIntensity <= 0.01) {
      mat.envMapIntensity = 1.18;
    }
  }
  for (const tex of [mat.map, mat.normalMap, mat.roughnessMap, mat.metalnessMap, mat.aoMap]) {
    if (tex) {
      tex.anisotropy = 4;
      tex.needsUpdate = true;
    }
  }
  mat.needsUpdate = true;
}

function configurePrototype(key: ModelKey, root: THREE.Group): THREE.Group {
  root.updateMatrixWorld(true);
  mergeSubtreeStaticMeshes(root);
  root.updateMatrixWorld(true);

  const parts: PrototypePart[] = [];
  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.castShadow = true;
      obj.receiveShadow = true;
      obj.userData.sharedGeometry = true;
      if (Array.isArray(obj.material)) {
        for (const mat of obj.material) {
          calibratePbrMaterial(mat);
        }
      } else if (obj.material) {
        calibratePbrMaterial(obj.material);
      }
      if (obj.geometry && obj.material) {
        const matName = Array.isArray(obj.material)
          ? obj.material.map((m) => m.name).join(" ").toLowerCase()
          : obj.material.name.toLowerCase();
        parts.push({
          geo: obj.geometry,
          mat: obj.material,
          localMatrix: obj.matrixWorld.clone(),
          materialNameLower: matName,
        });
      }
    }
  });
  prototypePartsCache.set(key, parts);
  return root;
}

export function preloadOfficeModels(): Promise<void> {
  if (preloadPromise) return preloadPromise;
  preloadPromise = Promise.all(
    ALL_MODEL_KEYS.map(async (key) => {
      try {
        const gltf = await loader.loadAsync(withBasePath(`/models/${key}.glb${ASSET_QUERY}`));
        prototypeCache.set(key, configurePrototype(key, gltf.scene));
        loadedCount += 1;
      } catch {
      } finally {
        settledCount += 1;
        if (settledCount < ALL_MODEL_KEYS.length) {
          emitProgress(false);
        }
      }
    }),
  ).then(() => {
    preloadDone = true;
    emitProgress(true);
    for (const cb of listeners) {
      cb();
    }
  });
  return preloadPromise;
}

export function getModelLoadProgress(): ModelLoadProgress {
  return progressSnapshot;
}

export function onModelLoadProgress(cb: (progress: ModelLoadProgress) => void): () => void {
  progressListeners.add(cb);
  return () => {
    progressListeners.delete(cb);
  };
}

export function onModelsReady(cb: () => void): () => void {
  listeners.add(cb);
  if (preloadDone) {
    cb();
  }
  return () => {
    listeners.delete(cb);
  };
}

export function areModelsLoaded(): boolean {
  return loadedCount > 0;
}

export function getModelPrototype(key: ModelKey): THREE.Group | null {
  return prototypeCache.get(key) ?? null;
}

export function getModelPrototypeParts(key: ModelKey): readonly PrototypePart[] | null {
  return prototypePartsCache.get(key) ?? null;
}

export function cloneModel(key: ModelKey, options?: { cloneMaterials?: boolean }): THREE.Group | null {
  const proto = prototypeCache.get(key);
  if (!proto) return null;
  const clone = proto.clone(true);
  clone.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.castShadow = true;
      obj.receiveShadow = true;
      obj.userData.sharedGeometry = true;
      if (options?.cloneMaterials) {
        if (Array.isArray(obj.material)) {
          obj.material = obj.material.map((m) => m.clone());
        } else if (obj.material) {
          obj.material = obj.material.clone();
        }
      } else {
        obj.userData.sharedMaterial = true;
      }
    }
  });
  return clone;
}

export interface InstanceTransform {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly sx: number;
  readonly sy: number;
  readonly sz: number;
  readonly rotY: number;
}

const instBaseMat = new THREE.Matrix4();
const instFinalMat = new THREE.Matrix4();
const instPos = new THREE.Vector3();
const instQuat = new THREE.Quaternion();
const instScl = new THREE.Vector3();
const instEuler = new THREE.Euler();

export function buildInstancedGLB(
  key: ModelKey,
  transforms: readonly InstanceTransform[],
  options?: {
    castShadow?: boolean;
    receiveShadow?: boolean;
    excludeMaterialKeyword?: string;
  },
): THREE.Group | null {
  if (transforms.length === 0) return null;
  const parts = prototypePartsCache.get(key);
  if (!parts || parts.length === 0) return null;

  const excludeKey = options?.excludeMaterialKeyword?.toLowerCase();
  const group = new THREE.Group();
  let added = 0;

  for (let p = 0; p < parts.length; p += 1) {
    const part = parts[p]!;
    if (excludeKey && part.materialNameLower.includes(excludeKey)) continue;
    const inst = new THREE.InstancedMesh(part.geo, part.mat, transforms.length);
    inst.castShadow = options?.castShadow ?? false;
    inst.receiveShadow = options?.receiveShadow ?? false;
    inst.userData.sharedGeometry = true;
    inst.userData.sharedMaterial = true;
    inst.matrixAutoUpdate = false;
    for (let i = 0; i < transforms.length; i += 1) {
      const tr = transforms[i]!;
      instPos.set(tr.x, tr.y, tr.z);
      instEuler.set(0, tr.rotY, 0);
      instQuat.setFromEuler(instEuler);
      instScl.set(tr.sx, tr.sy, tr.sz);
      instBaseMat.compose(instPos, instQuat, instScl);
      instFinalMat.multiplyMatrices(instBaseMat, part.localMatrix);
      inst.setMatrixAt(i, instFinalMat);
    }
    inst.instanceMatrix.needsUpdate = true;
    inst.computeBoundingSphere();
    group.add(inst);
    added += 1;
  }
  if (added === 0) return null;
  group.matrixAutoUpdate = false;
  return group;
}

const tintScratchColor = new THREE.Color();

export function tintNamedMaterial(root: THREE.Object3D, materialName: string, colorHex: string | number): void {
  tintScratchColor.set(colorHex);
  const needle = materialName.toLowerCase();
  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    for (const mat of mats) {
      if (
        mat instanceof THREE.MeshStandardMaterial &&
        mat.name.toLowerCase().includes(needle)
      ) {
        mat.color.copy(tintScratchColor);
      }
    }
  });
}

export function replaceNamedMaterial(
  root: THREE.Object3D,
  materialName: string,
  replacement: THREE.Material,
): boolean {
  let replaced = false;
  const needle = materialName.toLowerCase();
  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    if (Array.isArray(obj.material)) {
      const next = obj.material.map((m) => {
        if (m.name.toLowerCase().includes(needle)) {
          replaced = true;
          return replacement;
        }
        return m;
      });
      obj.material = next;
    } else if (obj.material && obj.material.name.toLowerCase().includes(needle)) {
      obj.material = replacement;
      replaced = true;
    }
  });
  return replaced;
}

export function disposeObjectSafe(obj: THREE.Object3D): void {
  obj.traverse((child) => {
    if (child instanceof THREE.Sprite) {
      if (!child.userData.sharedMaterial && child.material) {
        child.material.dispose();
      }
      return;
    }
    if (child instanceof THREE.Mesh || child instanceof THREE.Points || child instanceof THREE.Line) {
      if (!child.userData.sharedGeometry && child.geometry) {
        child.geometry.dispose();
      }
      if (!child.userData.sharedMaterial && child.material) {
        const mats = Array.isArray(child.material) ? child.material : [child.material];
        for (const mat of mats) {
          mat.dispose();
        }
      }
    }
  });
}

export type PbrTextureName =
  | "oak_herringbone"
  | "hallway_terrazzo"
  | "park_grass"
  | "asphalt"
  | "stone_paver";

const PBR_HAS_ROUGHNESS: Record<PbrTextureName, boolean> = {
  oak_herringbone: true,
  hallway_terrazzo: true,
  park_grass: false,
  asphalt: true,
  stone_paver: false,
};

export interface PbrTextureSet {
  readonly map: THREE.Texture;
  readonly normalMap: THREE.Texture;
  readonly roughnessMap?: THREE.Texture;
}

const textureLoader = new THREE.TextureLoader();
const textureSetCache = new Map<PbrTextureName, PbrTextureSet>();

export function getPbrTextureSet(
  name: PbrTextureName,
  anisotropy: number,
  hasRoughness = PBR_HAS_ROUGHNESS[name],
): PbrTextureSet {
  const cached = textureSetCache.get(name);
  if (cached) return cached;

  const configure = (tex: THREE.Texture, isColor: boolean): THREE.Texture => {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.anisotropy = Math.min(4, anisotropy);
    if (isColor) {
      tex.colorSpace = THREE.SRGBColorSpace;
    }
    return tex;
  };

  const load = (kind: "color" | "normal" | "rough") =>
    configure(textureLoader.load(withBasePath(`/textures/${name}_${kind}.png${ASSET_QUERY}`)), kind === "color");
  const map = load("color");
  const normalMap = load("normal");
  const roughnessMap = hasRoughness ? load("rough") : undefined;

  const set: PbrTextureSet = { map, normalMap, roughnessMap };
  textureSetCache.set(name, set);
  return set;
}
