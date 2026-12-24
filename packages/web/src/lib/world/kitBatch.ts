import * as THREE from "three";
import type { Placement } from "./plan.ts";
import { withBasePath } from "../appUrl.ts";
import { getAssetVersionQuery } from "../modelLoader.ts";
import { WIND_GLSL, windUniforms } from "./wind.ts";

export const KIT_UNIT = 32;
const SHADOW_SUFFIX = "#shadow";
const FAR_SUFFIX = "#far";
export const MATTE_CODE = 240;

export type Kit = ReadonlyMap<string, THREE.BufferGeometry>;
export type KitName = "office" | "city";

interface KitEntry {
  readonly name: string;
  readonly vertices: number;
  readonly indices: number;
  readonly wide: boolean;
  readonly offset: number;
}

export const kitUniforms = {
  uNight: { value: 0 },
  uGlow: { value: 1 },
  uPeek: { value: new THREE.Vector4(0, 0, 0, 0) },
  uSkyTone: { value: new THREE.Color() },
};

function readKit(buffer: ArrayBuffer, kit: Map<string, THREE.BufferGeometry>): void {
  const headLength = new DataView(buffer).getUint32(0, true);
  const entries: readonly KitEntry[] = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 4, headLength)));
  const body = 4 + headLength;
  for (const entry of entries) {
    const count = entry.vertices * 4;
    const at = body + entry.offset;
    const normals = new Int8Array(buffer, at + count * 2, count);
    const tones = new Uint8Array(buffer, at + count * 3, count);
    for (let i = 3; i < count; i += 4) {
      if (tones[i]! >= MATTE_CODE) tones[i] = MATTE_CODE + Math.round((normals[i]! / 127) * 15);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(new Int16Array(buffer, at, count), 4, true));
    geometry.setAttribute("normal", new THREE.BufferAttribute(normals, 4, true));
    geometry.setAttribute("tone", new THREE.BufferAttribute(tones, 4, true));
    const indexAt = at + count * 4;
    geometry.setIndex(
      new THREE.BufferAttribute(entry.wide ? new Uint32Array(buffer, indexAt, entry.indices) : new Uint16Array(buffer, indexAt, entry.indices), 1),
    );
    kit.set(entry.name, geometry);
  }
}

async function fetchKit(name: KitName): Promise<ArrayBuffer> {
  const response = await fetch(withBasePath(`/models/world/${name}.kit${getAssetVersionQuery()}`));
  return response.arrayBuffer();
}

export async function loadKits(names: readonly KitName[]): Promise<Kit> {
  const kit = new Map<string, THREE.BufferGeometry>();
  for (const buffer of await Promise.all(names.map(fetchKit))) readKit(buffer, kit);
  return kit;
}

const VERTEX_HEAD = `
attribute vec4 tone;
varying vec3 vTone;
varying vec3 vSpot;
flat varying float vCode;
flat varying float vSeed;
flat varying vec3 vTint;
${WIND_GLSL}
`;

const VERTEX_PROJECT = `
float kitId = getIndirectIndex(gl_DrawID);
vTone = pow(tone.rgb, vec3(2.2));
vCode = floor(tone.a * 255.0 + 0.5);
vSeed = fract(sin(kitId * 12.9898 + batchingMatrix[3].x * 3.17) * 43758.5453);
vTint = getBatchingColor(kitId).rgb;
vec4 mvPosition = batchingMatrix * vec4(transformed, 1.0);
float bendable = max(0.0, vCode - ${MATTE_CODE}.0) / 15.0;
if (bendable > 0.0) mvPosition.xyz += swayAt(mvPosition.xz, vSeed) * bendable * 0.22;
vSpot = mvPosition.xyz;
mvPosition = modelViewMatrix * mvPosition;
gl_Position = projectionMatrix * mvPosition;
`;

const FRAGMENT_HEAD = `
varying vec3 vTone;
varying vec3 vSpot;
flat varying float vCode;
flat varying float vSeed;
flat varying vec3 vTint;
uniform float uNight;
uniform float uGlow;
uniform vec4 uPeek;
uniform vec3 uSkyTone;
float kitHash(float n) { return fract(sin(n * 78.233 + vSeed * 311.7) * 43758.5453); }
`;

const FRAGMENT_COLOR = `
#ifdef KIT_PEEK
{
  vec3 toFocus = uPeek.xyz - cameraPosition;
  float reach = length(toFocus);
  vec3 ray = toFocus / reach;
  vec3 offset = vSpot - cameraPosition;
  float along = dot(offset, ray);
  float gap = length(offset - ray * along);
  float open = (1.0 - smoothstep(uPeek.w * 0.62, uPeek.w, gap)) * step(along, reach - 1.1) * smoothstep(-0.2, 0.5, vSpot.y);
  float grain = fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(0.06711056, 0.00583715))));
  if (open > grain + 0.02) discard;
}
#endif
vec3 kitTone = vTone;
#ifndef KIT_PEEK
kitTone = mix(kitTone, vec3(dot(kitTone, vec3(0.2126, 0.7152, 0.0722))), 0.42);
#endif
vec3 kitGlow = vec3(0.0);
float isGlass = step(99.5, vCode) * step(vCode, 199.5);
float isLamp = step(209.5, vCode) * step(vCode, 224.5);
float isPaint = step(224.5, vCode) * step(vCode, 239.5);
kitTone *= mix(vec3(1.0), vTint, isPaint);
if (isGlass > 0.5) {
  float sheen = fract((vSpot.x + vSpot.z) * 0.31 + vSpot.y * 0.36 + vSeed);
  float streak = smoothstep(0.1, 0.14, sheen) * smoothstep(0.34, 0.3, sheen) + 0.6 * smoothstep(0.4, 0.42, sheen) * smoothstep(0.48, 0.46, sheen);
  kitTone = mix(kitTone, uSkyTone, 0.35) + streak * 0.16 * (1.0 - uNight);
  float room = kitHash(vCode);
  float isAwake = step(0.42, room) * smoothstep(0.35, 0.8, uNight + kitHash(vCode + 3.0) * 0.25);
  vec3 lamp = mix(vec3(1.0, 0.62, 0.26), vec3(1.0, 0.84, 0.55), kitHash(vCode + 7.0));
  lamp = mix(lamp, vec3(0.45, 0.72, 1.0), step(0.93, room));
  kitGlow += lamp * isAwake * 0.95;
  kitTone *= mix(1.0, 0.45, uNight);
}
kitGlow += kitTone * isLamp * (0.32 + uNight * 1.35) * uGlow;
diffuseColor.rgb = kitTone;
`;

function createKitMaterial(isPeekable: boolean): THREE.MeshStandardMaterial {
  const material = new THREE.MeshStandardMaterial({ roughness: 0.82, metalness: 0, side: THREE.DoubleSide });
  if (isPeekable) material.defines = { ...material.defines, KIT_PEEK: 1 };
  material.customProgramCacheKey = () => `world-kit-${isPeekable}`;
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, kitUniforms, windUniforms);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", `#include <common>\n${VERTEX_HEAD}`)
      .replace("#include <project_vertex>", VERTEX_PROJECT);
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>\n${FRAGMENT_HEAD}`)
      .replace("#include <color_fragment>", FRAGMENT_COLOR)
      .replace("#include <normal_fragment_begin>", "vec3 normal = normalize(vNormal);\nvec3 nonPerturbedNormal = normal;")
      .replace("#include <emissivemap_fragment>", "totalEmissiveRadiance += kitGlow;");
  };
  return material;
}

const materials = { peek: createKitMaterial(true), solid: createKitMaterial(false) };
const casterMaterial = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, side: THREE.DoubleSide });

const position = new THREE.Vector3();
const rotation = new THREE.Quaternion();
const scaling = new THREE.Vector3();
const turn = new THREE.Euler(0, 0, 0, "YXZ");
const matrix = new THREE.Matrix4();
const tint = new THREE.Color();

function composeMatrix(p: Placement): THREE.Matrix4 {
  position.set(p.x, p.y, p.z);
  rotation.setFromEuler(turn.set(0, p.rotY, p.roll ?? 0));
  if (typeof p.scale === "number") scaling.setScalar(p.scale);
  else scaling.set(...p.scale);
  return matrix.compose(position, rotation, scaling.multiplyScalar(KIT_UNIT));
}

function buildMesh(geometries: readonly { readonly name: string; readonly geometry: THREE.BufferGeometry }[], count: number, material: THREE.Material) {
  let vertices = 0;
  let indices = 0;
  for (const { geometry } of geometries) {
    vertices += geometry.attributes.position!.count;
    indices += geometry.index!.count;
  }
  const mesh = new THREE.BatchedMesh(count, vertices, indices, material);
  mesh.sortObjects = false;
  mesh.userData.sharedMaterial = true;
  const ids = new Map(geometries.map(({ name, geometry }) => [name, mesh.addGeometry(geometry)]));
  return { mesh, ids };
}

export class KitBatch {
  readonly root = new THREE.Group();
  readonly #mesh: THREE.BatchedMesh;
  readonly #caster: THREE.BatchedMesh | null;
  readonly #casterIds: (number | null)[];

  constructor(kit: Kit, placements: readonly Placement[], isPeekable = false) {
    const modelOf = (p: Placement) => (p.isShadowless && kit.has(p.asset + FAR_SUFFIX) ? p.asset + FAR_SUFFIX : p.asset);
    const used = [...new Set(placements.map(modelOf))].map((name) => ({ name, geometry: kit.get(name)! }));
    const { mesh, ids } = buildMesh(used, placements.length, isPeekable ? materials.peek : materials.solid);
    mesh.receiveShadow = true;
    for (const p of placements) {
      const id = mesh.addInstance(ids.get(modelOf(p))!);
      mesh.setMatrixAt(id, composeMatrix(p));
      mesh.setColorAt(id, tint.set(p.tint ?? 0xffffff));
    }
    this.#mesh = mesh;
    this.root.add(mesh);

    const casting = placements.filter((p) => !p.isShadowless);
    if (casting.length === 0) {
      this.#caster = null;
      this.#casterIds = [];
      return;
    }
    const casters = [...new Set(casting.map((p) => p.asset))].map((name) => ({ name, geometry: kit.get(name + SHADOW_SUFFIX) ?? kit.get(name)! }));
    const shadow = buildMesh(casters, casting.length, casterMaterial);
    shadow.mesh.castShadow = true;
    this.#casterIds = placements.map((p) => {
      if (p.isShadowless) return null;
      const id = shadow.mesh.addInstance(shadow.ids.get(p.asset)!);
      shadow.mesh.setMatrixAt(id, composeMatrix(p));
      return id;
    });
    this.#caster = shadow.mesh;
    this.root.add(shadow.mesh);
  }

  setVisible(index: number, isVisible: boolean): void {
    this.#mesh.setVisibleAt(index, isVisible);
    const caster = this.#casterIds[index];
    if (this.#caster && caster !== null && caster !== undefined) this.#caster.setVisibleAt(caster, isVisible);
  }

  move(index: number, placement: Placement): void {
    this.#mesh.setMatrixAt(index, composeMatrix(placement));
  }

  dispose(): void {
    this.#mesh.dispose();
    this.#caster?.dispose();
  }
}
