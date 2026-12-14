import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import type { FurnitureKind } from "@t3-office/protocol";
import { withBasePath } from "./appUrl.ts";

export type ModelKey =
  | "player"
  | "agent-claude"
  | "agent-codex"
  | "agent-gemini"
  | "agent-generic"
  | "desk"
  | "monitor"
  | "ergo-chair"
  | `furniture/${FurnitureKind}`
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

const loader = new GLTFLoader();
const prototypeCache = new Map<ModelKey, THREE.Group>();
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

function normalizeFoliageMaterial(mat: THREE.Material): void {
  if (!(mat instanceof THREE.MeshStandardMaterial)) return;
  const isFoliageCard = mat.name.includes("FoliageCard") || mat.alphaTest > 0;
  if (!isFoliageCard) return;
  mat.alphaTest = 0.42;
  mat.transparent = false;
  mat.depthWrite = true;
  mat.side = THREE.DoubleSide;
  mat.roughness = 0.88;
  mat.metalness = 0;
  if (mat.map) {
    mat.map.anisotropy = 8;
    mat.map.needsUpdate = true;
  }
  mat.needsUpdate = true;
}

function configurePrototype(root: THREE.Group): THREE.Group {
  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.castShadow = true;
      obj.receiveShadow = true;
      obj.userData.sharedGeometry = true;
      if (Array.isArray(obj.material)) {
        for (const mat of obj.material) {
          normalizeFoliageMaterial(mat);
        }
      } else if (obj.material) {
        normalizeFoliageMaterial(obj.material);
      }
    }
  });
  return root;
}

export function preloadOfficeModels(): Promise<void> {
  if (preloadPromise) return preloadPromise;
  preloadPromise = Promise.all(
    ALL_MODEL_KEYS.map(async (key) => {
      try {
        const gltf = await loader.loadAsync(withBasePath(`/models/${key}.glb`));
        prototypeCache.set(key, configurePrototype(gltf.scene));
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

export function buildInstancedGLB(
  key: ModelKey,
  transforms: readonly InstanceTransform[],
  options?: { castShadow?: boolean; receiveShadow?: boolean },
): THREE.Group | null {
  if (transforms.length === 0) return null;
  const proto = prototypeCache.get(key);
  if (!proto) return null;

  proto.updateMatrixWorld(true);
  const parts: Array<{
    readonly geo: THREE.BufferGeometry;
    readonly mat: THREE.Material | THREE.Material[];
    readonly localMatrix: THREE.Matrix4;
  }> = [];
  proto.traverse((obj) => {
    if (obj instanceof THREE.Mesh && obj.geometry && obj.material) {
      parts.push({
        geo: obj.geometry,
        mat: obj.material,
        localMatrix: obj.matrixWorld.clone(),
      });
    }
  });
  if (parts.length === 0) return null;

  const group = new THREE.Group();
  const baseMat = new THREE.Matrix4();
  const finalMat = new THREE.Matrix4();
  const pos = new THREE.Vector3();
  const quat = new THREE.Quaternion();
  const scl = new THREE.Vector3();
  const euler = new THREE.Euler();

  for (const part of parts) {
    const inst = new THREE.InstancedMesh(part.geo, part.mat, transforms.length);
    inst.castShadow = options?.castShadow ?? false;
    inst.receiveShadow = options?.receiveShadow ?? false;
    inst.userData.sharedGeometry = true;
    inst.userData.sharedMaterial = true;
    inst.matrixAutoUpdate = false;
    for (let i = 0; i < transforms.length; i += 1) {
      const tr = transforms[i]!;
      pos.set(tr.x, tr.y, tr.z);
      euler.set(0, tr.rotY, 0);
      quat.setFromEuler(euler);
      scl.set(tr.sx, tr.sy, tr.sz);
      baseMat.compose(pos, quat, scl);
      finalMat.multiplyMatrices(baseMat, part.localMatrix);
      inst.setMatrixAt(i, finalMat);
    }
    inst.instanceMatrix.needsUpdate = true;
    inst.computeBoundingSphere();
    group.add(inst);
  }
  group.matrixAutoUpdate = false;
  return group;
}

export function tintNamedMaterial(root: THREE.Object3D, materialName: string, colorHex: string | number): void {
  const color = new THREE.Color(colorHex);
  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    for (const mat of mats) {
      if (
        mat instanceof THREE.MeshStandardMaterial &&
        mat.name.toLowerCase().includes(materialName.toLowerCase())
      ) {
        mat.color.copy(color);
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
  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    if (Array.isArray(obj.material)) {
      const next = obj.material.map((m) => {
        if (m.name.toLowerCase().includes(materialName.toLowerCase())) {
          replaced = true;
          return replacement;
        }
        return m;
      });
      obj.material = next;
    } else if (obj.material && obj.material.name.toLowerCase().includes(materialName.toLowerCase())) {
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
    tex.anisotropy = anisotropy;
    if (isColor) {
      tex.colorSpace = THREE.SRGBColorSpace;
    }
    return tex;
  };

  const load = (kind: "color" | "normal" | "rough") =>
    configure(textureLoader.load(withBasePath(`/textures/${name}_${kind}.png`)), kind === "color");
  const map = load("color");
  const normalMap = load("normal");
  const roughnessMap = hasRoughness ? load("rough") : undefined;

  const set: PbrTextureSet = { map, normalMap, roughnessMap };
  textureSetCache.set(name, set);
  return set;
}
