import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

const PRESERVED_NODE_NAMES: ReadonlySet<string> = new Set([
  "BodyPivot",
  "SpinePivot",
  "NeckPivot",
  "HeadPivot",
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
  "robotlogo",
];

export class MergedPbrMaterial extends THREE.MeshStandardMaterial {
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

export function getMergedPbrMaterial(side: THREE.Side, flatShading: boolean): MergedPbrMaterial {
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

function optimizeMaterial(mat: THREE.Material): void {
  if (!(mat instanceof THREE.MeshPhysicalMaterial) || mat.transmission === 0) return;
  mat.opacity = Math.max(0.18, Math.min(0.42, 1 - mat.transmission * 0.72));
  mat.transmission = 0;
  mat.thickness = 0;
  mat.transparent = true;
  mat.roughness = Math.min(mat.roughness, 0.12);
  mat.depthWrite = false;
  mat.needsUpdate = true;
}

function eraseInkShells(root: THREE.Object3D): void {
  const shells: THREE.Object3D[] = [];
  root.traverse((object) => {
    if (object instanceof THREE.Mesh && object.material.name.toLowerCase().includes("inkoutline")) shells.push(object);
  });
  for (const shell of shells) shell.removeFromParent();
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

export function shapeModel(root: THREE.Group): THREE.Group {
  eraseInkShells(root);
  giveSpine(root);
  root.updateMatrixWorld(true);
  mergeSubtreeStaticMeshes(root);
  root.traverse((object) => {
    if (object instanceof THREE.Mesh) for (const material of [object.material].flat()) optimizeMaterial(material);
  });
  return root;
}
