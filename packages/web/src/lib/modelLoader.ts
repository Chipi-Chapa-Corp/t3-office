import * as THREE from "three";
import type { SceneRenderer } from "./render/gl/sceneRenderer.ts";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { FurnitureKind, ObjectTransform } from "@t3-office/protocol";
import { withBasePath } from "./appUrl.ts";
import { loadFlapFont } from "./flapBoards3d.ts";
import { attachAutoInkOutlines, getInkOutlineMaterial } from "./stylizedToon.ts";

declare const __ASSET_VERSION__: string | undefined;
const ASSET_QUERY = typeof __ASSET_VERSION__ === "string" && __ASSET_VERSION__.length > 0 ? `?v=${__ASSET_VERSION__}` : "";

export function getAssetVersionQuery(): string {
  return ASSET_QUERY;
}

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
  | "exterior/robot_cab"
  | "exterior/robot_bus"
  | "exterior/bench"
  | "exterior/lamp_post"
  | "exterior/fountain"
  | "exterior/pergola"
  | "exterior/planter"
  | "janitor/bed"
  | "janitor/nightstand"
  | "janitor/supply_shelf"
  | "janitor/mop_held"
  | "janitor/janitor_cap";

const CORE_MODEL_KEYS: readonly ModelKey[] = [
  "player",
  "agent-claude",
  "agent-codex",
  "agent-gemini",
  "agent-generic",
  "desk",
  "monitor",
  "ergo-chair",
  "furniture/mop_bucket",
  "exterior/tree_oak",
  "exterior/tree_pine",
  "exterior/bush",
  "exterior/car",
  "exterior/bench",
  "exterior/lamp_post",
  "exterior/fountain",
  "exterior/pergola",
  "exterior/planter",
  "janitor/bed",
  "janitor/nightstand",
  "janitor/supply_shelf",
  "janitor/mop_held",
  "janitor/janitor_cap",
];

const FURNITURE_MODEL_KEYS: readonly `furniture/${FurnitureKind}`[] = [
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
];

const FURNITURE_MODEL_KEY_SET: ReadonlySet<string> = new Set(FURNITURE_MODEL_KEYS);

export interface ModelLoadProgress {
  readonly loaded: number;
  readonly total: number;
  readonly done: boolean;
}

const PRESERVED_NODE_NAMES: ReadonlySet<string> = new Set([
  "BodyPivot",
  "SpinePivot",
  "NeckPivot",
  "HeadPivot",
  "HairTop",
  "Mouth",
  "LeftLegPivot",
  "RightLegPivot",
  "LeftKneePivot",
  "RightKneePivot",
  "LeftAnklePivot",
  "RightAnklePivot",
  "LeftArmPivot",
  "RightArmPivot",
  "LeftElbowPivot",
  "RightElbowPivot",
  "LeftHandAttach",
  "RightHandAttach",
  "LeftHandPivot",
  "RightHandPivot",
  "LeftIndexPivot",
  "RightIndexPivot",
  "LeftFingersPivot",
  "RightFingersPivot",
  "SeatPivot",
  "EmblemPivot",
  "Wheel_FL",
  "Wheel_FR",
  "Wheel_RL",
  "Wheel_RR",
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
  "BucketMop",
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
  "inkoutline",
  "robotlogo",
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
  readonly pivotName: string;
}

const loader = new GLTFLoader();
const prototypeCache = new Map<ModelKey, THREE.Group>();
const prototypePartsCache = new Map<ModelKey, readonly PrototypePart[]>();
const inFlightLoads = new Map<ModelKey, Promise<void>>();
const listeners = new Set<() => void>();
const furnitureModelListeners = new Set<(kind: FurnitureKind) => void>();
const progressListeners = new Set<(progress: ModelLoadProgress) => void>();
let preloadPromise: Promise<void> | null = null;
let backgroundFurnitureStarted = false;
let loadedCount = 0;
let settledCount = 0;
let preloadDone = false;
let progressSnapshot: ModelLoadProgress = {
  loaded: 0,
  total: CORE_MODEL_KEYS.length,
  done: false,
};

function emitProgress(done: boolean): void {
  progressSnapshot = {
    loaded: settledCount,
    total: CORE_MODEL_KEYS.length,
    done,
  };
  for (const cb of progressListeners) {
    cb(progressSnapshot);
  }
}

function optimizeMaterial(mat: THREE.Material): void {
  if (!(mat instanceof THREE.MeshStandardMaterial)) return;
  if (mat instanceof THREE.MeshPhysicalMaterial && mat.transmission > 0) {
    const trans = mat.transmission;
    mat.transmission = 0;
    mat.thickness = 0;
    mat.transparent = true;
    mat.opacity = Math.max(0.18, Math.min(0.42, 1 - trans * 0.72));
    mat.roughness = Math.min(mat.roughness, 0.12);
    mat.depthWrite = false;
    mat.needsUpdate = true;
  }
  const isFoliageCard = mat.name.includes("FoliageCard") || mat.alphaTest > 0;
  if (!isFoliageCard) return;
  mat.alphaTest = 0.42;
  mat.transparent = false;
  mat.depthWrite = true;
  mat.side = THREE.DoubleSide;
  mat.roughness = 0.88;
  mat.metalness = 0;
  if (mat.map) {
    mat.map.anisotropy = 4;
    mat.map.needsUpdate = true;
  }
  mat.needsUpdate = true;
}

function isInkOutlineMaterial(mat: THREE.Material | THREE.Material[]): boolean {
  const mats = Array.isArray(mat) ? mat : [mat];
  return mats.some((m) => m.name.toLowerCase().includes("inkoutline"));
}

function getAutoOutlineThickness(key: ModelKey): number {
  if (key === "player") return 0.0055;
  if (key.startsWith("janitor/")) return 0.009;
  if (key.startsWith("furniture/")) return 0.009;
  if (key.startsWith("exterior/")) return 0.016;
  return 0;
}

function giveSpine(root: THREE.Object3D): void {
  const body = root.getObjectByName("BodyPivot");
  const head = root.getObjectByName("HeadPivot");
  if (!body || !head) return;
  const spine = new THREE.Group();
  spine.name = "SpinePivot";
  const neck = new THREE.Group();
  neck.name = "NeckPivot";
  spine.add(...body.children.filter(({ name }) => name !== "LeftLegPivot" && name !== "RightLegPivot"));
  neck.add(head);
  spine.add(neck);
  body.add(spine);
}

function configurePrototype(key: ModelKey, root: THREE.Group): THREE.Group {
  giveSpine(root);
  root.updateMatrixWorld(true);
  const autoThickness = getAutoOutlineThickness(key);
  if (autoThickness > 0) {
    attachAutoInkOutlines(root, autoThickness);
  }
  mergeSubtreeStaticMeshes(root);
  root.updateMatrixWorld(true);

  const inkMat = getInkOutlineMaterial();
  const parts: PrototypePart[] = [];
  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      const isInk = obj.userData.isInkOutline === true || isInkOutlineMaterial(obj.material);
      if (isInk) {
        if (!obj.userData.isInkOutline) {
          obj.material = inkMat;
          obj.userData.isInkOutline = true;
        }
        obj.castShadow = false;
        obj.receiveShadow = false;
        obj.userData.sharedMaterial = true;
      } else {
        obj.castShadow = true;
        obj.receiveShadow = true;
      }
      obj.userData.sharedGeometry = true;
      if (!isInk) {
        if (Array.isArray(obj.material)) {
          for (const mat of obj.material) {
            optimizeMaterial(mat);
          }
        } else if (obj.material) {
          optimizeMaterial(obj.material);
        }
      }
      if (obj.geometry && obj.material) {
        const matName = isInk
          ? "inkoutline"
          : Array.isArray(obj.material)
            ? obj.material.map((m) => m.name).join(" ").toLowerCase()
            : obj.material.name.toLowerCase();
        parts.push({
          geo: obj.geometry,
          mat: obj.material,
          localMatrix: obj.matrixWorld.clone(),
          materialNameLower: matName,
          pivotName: obj.parent!.name,
        });
      }
    }
  });
  prototypePartsCache.set(key, parts);
  return root;
}

export function loadModel(key: ModelKey): Promise<void> {
  if (prototypeCache.has(key)) return Promise.resolve();
  const existing = inFlightLoads.get(key);
  if (existing) return existing;

  const task = loader
    .loadAsync(withBasePath(`/models/${key}.glb${ASSET_QUERY}`))
    .then((gltf) => {
      prototypeCache.set(key, configurePrototype(key, gltf.scene));
      loadedCount += 1;
      if (key.startsWith("furniture/")) {
        const kind = key.slice("furniture/".length) as FurnitureKind;
        for (const cb of furnitureModelListeners) {
          cb(kind);
        }
      }
    })
    .catch(() => {})
    .finally(() => {
      inFlightLoads.delete(key);
    });

  inFlightLoads.set(key, task);
  return task;
}

function yieldIdleFrame(): Promise<void> {
  return new Promise((resolve) => {
    if (typeof requestAnimationFrame === "function") {
      requestAnimationFrame(() => resolve());
    } else {
      setTimeout(resolve, 0);
    }
  });
}

function startBackgroundFurniturePreload(): void {
  if (backgroundFurnitureStarted) return;
  backgroundFurnitureStarted = true;
  void (async () => {
    await Promise.all([loadModel("exterior/robot_cab"), loadModel("exterior/robot_bus")]);
    const batchSize = 3;
    for (let i = 0; i < FURNITURE_MODEL_KEYS.length; i += batchSize) {
      const batch = FURNITURE_MODEL_KEYS.slice(i, i + batchSize).filter(
        (key) => !prototypeCache.has(key) && !inFlightLoads.has(key),
      );
      if (batch.length > 0) {
        await Promise.all(batch.map((key) => loadModel(key)));
        await yieldIdleFrame();
      }
    }
  })();
}

export function ensureFurnitureModel(kind: FurnitureKind): Promise<void> {
  const key = `furniture/${kind}` as ModelKey;
  if (!FURNITURE_MODEL_KEY_SET.has(key) && kind !== "mop_bucket") {
    return Promise.resolve();
  }
  return loadModel(key);
}

export function prioritizeFurnitureModels(kinds: Iterable<FurnitureKind>): void {
  const unique = new Set<FurnitureKind>();
  for (const kind of kinds) {
    const key = `furniture/${kind}`;
    if (FURNITURE_MODEL_KEY_SET.has(key) && !prototypeCache.has(key as ModelKey)) {
      unique.add(kind);
    }
  }
  for (const kind of unique) {
    void loadModel(`furniture/${kind}`);
  }
}

export function onFurnitureModelReady(cb: (kind: FurnitureKind) => void): () => void {
  furnitureModelListeners.add(cb);
  return () => {
    furnitureModelListeners.delete(cb);
  };
}

export function preloadOfficeModels(): Promise<void> {
  if (preloadPromise) return preloadPromise;
  preloadPromise = Promise.all([
    loadFlapFont(),
    ...CORE_MODEL_KEYS.map(async (key) => {
      try {
        await loadModel(key);
      } finally {
        settledCount += 1;
        if (settledCount < CORE_MODEL_KEYS.length) {
          emitProgress(false);
        }
      }
    }),
  ]).then(() => {
    preloadDone = true;
    emitProgress(true);
    for (const cb of listeners) {
      cb();
    }
    startBackgroundFurniturePreload();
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
      const isInk = obj.userData.isInkOutline === true;
      obj.castShadow = !isInk;
      obj.receiveShadow = !isInk;
      obj.userData.sharedGeometry = true;
      if (options?.cloneMaterials && !isInk) {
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
    const isInk = part.materialNameLower.includes("inkoutline");
    const inst = new THREE.InstancedMesh(part.geo, part.mat, transforms.length);
    inst.castShadow = isInk ? false : (options?.castShadow ?? false);
    inst.receiveShadow = isInk ? false : (options?.receiveShadow ?? false);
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

const bitmapLoader = new THREE.ImageBitmapLoader().setOptions({
  imageOrientation: "flipY",
  premultiplyAlpha: "none",
  colorSpaceConversion: "none",
});
const textureSetCache = new Map<PbrTextureName, PbrTextureSet>();
let uploadDecoded: (texture: THREE.Texture) => void = () => undefined;

export function preloadPbrTextures(renderer: SceneRenderer): void {
  uploadDecoded = (texture) => renderer.initTexture(texture);
  for (const name of Object.keys(PBR_HAS_ROUGHNESS) as PbrTextureName[]) {
    getPbrTextureSet(name, renderer.maxAnisotropy);
  }
}

export function getPbrTextureSet(
  name: PbrTextureName,
  anisotropy: number,
  hasRoughness = PBR_HAS_ROUGHNESS[name],
): PbrTextureSet {
  const cached = textureSetCache.get(name);
  if (cached) return cached;

  const load = (kind: "color" | "normal" | "rough"): THREE.Texture => {
    const texture = new THREE.Texture();
    texture.flipY = false;
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    texture.anisotropy = Math.min(8, anisotropy);
    if (kind === "color") texture.colorSpace = THREE.SRGBColorSpace;
    bitmapLoader.load(withBasePath(`/textures/${name}_${kind}.webp${ASSET_QUERY}`), (bitmap) => {
      texture.image = bitmap;
      texture.needsUpdate = true;
      uploadDecoded(texture);
    });
    return texture;
  };
  const map = load("color");
  const normalMap = load("normal");
  const roughnessMap = hasRoughness ? load("rough") : undefined;

  const set: PbrTextureSet = { map, normalMap, roughnessMap };
  textureSetCache.set(name, set);
  return set;
}
