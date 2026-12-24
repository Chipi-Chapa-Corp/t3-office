import * as THREE from "three";
import type { FurnitureKind, ObjectTransform } from "@t3-office/protocol";
import { publicAssetUrl } from "./appUrl.ts";
import { loadFlapFont } from "./flapBoards3d.ts";
import { type ModelKey, type PackName, packHolding } from "./models/modelKeys.ts";
import { unpackModels } from "./models/modelPack.ts";
import { onReplaced } from "./versionLife.ts";

export type { ModelKey } from "./models/modelKeys.ts";

export interface ModelLoadProgress {
  readonly loaded: number;
  readonly total: number;
  readonly done: boolean;
}

export interface PrototypePart {
  readonly geo: THREE.BufferGeometry;
  readonly mat: THREE.Material | THREE.Material[];
  readonly localMatrix: THREE.Matrix4;
  readonly materialNameLower: string;
  readonly pivotName: string;
}

const prototypeCache = new Map<ModelKey, THREE.Group>();
const prototypePartsCache = new Map<ModelKey, readonly PrototypePart[]>();
const packLoads = new Map<PackName, Promise<void>>();
const listeners = new Set<() => void>();
const furnitureModelListeners = new Set<(kind: FurnitureKind) => void>();
const progressListeners = new Set<(progress: ModelLoadProgress) => void>();
let preloadPromise: Promise<void> | null = null;
const NOT_STARTED: ModelLoadProgress = { loaded: 0, total: 2, done: false };
let progressSnapshot = NOT_STARTED;

onReplaced(() => {
  prototypeCache.clear();
  prototypePartsCache.clear();
  packLoads.clear();
  preloadPromise = null;
  progressSnapshot = NOT_STARTED;
});

function advanceProgress(done: boolean): void {
  progressSnapshot = { ...progressSnapshot, loaded: done ? progressSnapshot.total : progressSnapshot.loaded + 1, done };
  for (const cb of progressListeners) cb(progressSnapshot);
}

function registerPrototype(key: ModelKey, root: THREE.Group): void {
  root.updateMatrixWorld(true);
  const parts: PrototypePart[] = [];
  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    obj.castShadow = true;
    obj.receiveShadow = true;
    obj.userData.sharedGeometry = true;
    const materials: readonly THREE.Material[] = [obj.material].flat();
    parts.push({
      geo: obj.geometry,
      mat: obj.material,
      localMatrix: obj.matrixWorld.clone(),
      materialNameLower: materials.map(({ name }) => name).join(" ").toLowerCase(),
      pivotName: obj.parent!.name,
    });
  });
  prototypePartsCache.set(key, parts);
  prototypeCache.set(key, root);
}

async function loadPack(pack: PackName): Promise<void> {
  const response = await fetch(publicAssetUrl(`/models/${pack}.pack`));
  if (!response.ok) throw new Error(`Model pack ${pack} answered ${response.status}`);
  const models = unpackModels(await response.arrayBuffer()) as Map<ModelKey, THREE.Group>;
  for (const [key, root] of models) registerPrototype(key, root);
  for (const key of models.keys()) {
    if (!key.startsWith("furniture/")) continue;
    const kind = key.slice("furniture/".length) as FurnitureKind;
    for (const cb of furnitureModelListeners) cb(kind);
  }
}

function requestPack(pack: PackName): Promise<void> {
  let load = packLoads.get(pack);
  if (!load) {
    load = loadPack(pack).catch(() => {
      packLoads.delete(pack);
    });
    packLoads.set(pack, load);
  }
  return load;
}

export function loadModel(key: ModelKey): Promise<void> {
  const pack = packHolding(key);
  return pack ? requestPack(pack) : Promise.resolve();
}

export function startBackgroundFurniturePreload(): void {
  void requestPack("furniture");
}

export function ensureFurnitureModel(kind: FurnitureKind): Promise<void> {
  return loadModel(`furniture/${kind}`);
}

export function prioritizeFurnitureModels(kinds: Iterable<FurnitureKind>): void {
  for (const kind of kinds) void loadModel(`furniture/${kind}`);
}

export function onFurnitureModelReady(cb: (kind: FurnitureKind) => void): () => void {
  furnitureModelListeners.add(cb);
  return () => {
    furnitureModelListeners.delete(cb);
  };
}

export function preloadOfficeModels(): Promise<void> {
  preloadPromise ??= Promise.all([loadFlapFont(), loadModel("desk")].map((load) => load.then(() => advanceProgress(false)))).then(() => {
    advanceProgress(true);
    for (const cb of listeners) cb();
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
  if (progressSnapshot.done) {
    cb();
  }
  return () => {
    listeners.delete(cb);
  };
}

export function areModelsLoaded(): boolean {
  return prototypeCache.size > 0;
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

export type InstanceTransform = ObjectTransform;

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

export function disposeObjectSafe(obj: THREE.Object3D): void {
  obj.traverse((child) => {
    if (child instanceof THREE.Sprite) {
      if (!child.userData.sharedMaterial && child.material) {
        child.material.dispose();
      }
      return;
    }
    if (child instanceof THREE.InstancedMesh) child.dispose();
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
