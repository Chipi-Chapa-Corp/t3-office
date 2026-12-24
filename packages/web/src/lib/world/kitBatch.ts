import * as THREE from "three";
import type { Kit } from "./kit.ts";
import { SHADOW_ONLY_LAYER } from "../render/drawBatch.ts";
import { BARK_GLSL, LEAF_CENTER_GLSL, LEAF_FRAGMENT_GLSL, LEAF_GLOSS_GLSL, LEAF_LIGHT, LEAF_NORMAL_GLSL, LEAF_SPREAD_GLSL, LEAF_VERTEX_GLSL, THINNING } from "./foliageShader.ts";
import { BARKS, KIT_UNIT, LEAF_SKIN, LEVEL_SUFFIXES, MATTE_CODE, SHADOW_SUFFIX } from "./kitFormat.ts";
import type { Placement } from "./plan.ts";
import { CHROME_CODE, LAMP_CODES, PAINT_CODE } from "./sculptor.ts";
import { FOOTFALL_GLSL, footfallUniforms } from "./footfall.ts";
import { WIND_GLSL, windUniforms } from "./wind.ts";

const STEP_BETWEEN_CHECKS = 2;
const THINNING_STEPS = 48;
const LEVELS = [{ suffix: "", from: 0 }, ...LEVEL_SUFFIXES.map((suffix, i) => ({ suffix, from: THINNING[i]!.gone + STEP_BETWEEN_CHECKS }))];

export const kitUniforms = {
  uNight: { value: 0 },
  uGlow: { value: 1 },
  uPeek: { value: new THREE.Vector4(0, 0, 0, 0) },
  uSkyTone: { value: new THREE.Color() },
  uSunward: { value: new THREE.Vector3(0, 1, 0) },
};

const HEAD = `
#undef FLAT_SHADED
#define HAS_NORMAL
`;

export const VERTEX_HEAD = `
${HEAD}
attribute vec4 tone;
varying vec3 vTone;
varying vec3 vSpot;
flat varying float vCode;
flat varying float vSeed;
flat varying vec3 vTint;
flat varying float vState;
${WIND_GLSL}
${FOOTFALL_GLSL}
${LEAF_VERTEX_GLSL}
vec3 kitSpot;
`;

export const VERTEX_PROJECT = `
float kitId = getIndirectIndex(gl_DrawID);
vec3 foot = batchingMatrix[3].xyz;
vCode = floor(tone.a * 255.0 + 0.5);
vSeed = fract(sin(kitId * 12.9898 + foot.x * 3.17) * 43758.5453);
#ifndef KIT_CASTER
vTone = pow(tone.rgb, vec3(2.2));
vec4 livery = getBatchingColor(kitId);
vTint = livery.rgb;
vState = livery.a - 1.0;
#endif
${LEAF_CENTER_GLSL}
vec3 spot = (batchingMatrix * vec4(center, 1.0)).xyz;
if (skin > 0.5) spot += growApart(spot, foot, vSeed);
vSpot = spot;
float swayCode = max(0.0, vCode - ${MATTE_CODE}.0);
float bendable = isCard > 0.5 ? mod(swayCode - 1.0, 5.0) / 4.0 : swayCode / 15.0;
if (skin > 0.5) spot += leanInWind(spot, foot, bendable, vSeed);
else if (bendable > 0.0) spot += swayAt(spot.xz, vSeed) * bendable * 0.22;
if (bendable > 0.0) {
  vec3 parted = partAround(spot, 0.95) * min(1.0, bendable * 5.0);
  spot.xz += parted.xy * 0.22;
  float isLow = 1.0 - smoothstep(0.8, 1.3, spot.y - foot.y);
  spot.y = mix(spot.y, foot.y + 0.1, min(1.0, length(parted.xy)) * 0.72 * isLow);
  spot += sin(uWindTime * 26.0 + spot.yzx * 9.0) * 0.045 * parted.z;
}
${LEAF_SPREAD_GLSL}
kitSpot = spot;
vec4 mvPosition = modelViewMatrix * vec4(spot, 1.0);
gl_Position = projectionMatrix * mvPosition;
`;

const FRAGMENT_HEAD = `
${HEAD}
varying vec3 vTone;
varying vec3 vSpot;
flat varying float vCode;
flat varying float vSeed;
flat varying vec3 vTint;
flat varying float vState;
uniform float uNight;
uniform float uGlow;
uniform vec4 uPeek;
uniform vec3 uSkyTone;
${LEAF_FRAGMENT_GLSL}
${BARK_GLSL}
float leafLit = 0.0;
vec2 leafTilt = vec2(0.0);
vec2 leafCell(vec2 i) { return fract(sin(vec2(dot(i, vec2(127.1, 311.7)), dot(i, vec2(269.5, 183.3)))) * 43758.5453); }
float leafage(vec2 p) {
  vec2 i = floor(p); float top = -1.0; float shade = 0.62;
  for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) {
    vec2 cell = i + vec2(x, y); vec2 r = leafCell(cell);
    vec2 q = p - cell - 0.2 - r * 0.6; float a = r.x * 6.283; q = mat2(cos(a), -sin(a), sin(a), cos(a)) * q;
    float edge = length(vec2(abs(q.x) + 0.34, q.y)) - 0.86;
    if (edge < 0.0 && r.y > top) { top = r.y; shade = 0.78 + 0.42 * r.y + 0.35 * edge - 0.1 * smoothstep(0.05, 0.0, abs(q.x)); }
  }
  return shade;
}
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
  float open = (1.0 - smoothstep(uPeek.w * 0.62, uPeek.w, gap)) * step(along, reach - 1.1) * smoothstep(-0.2, 0.5, vSpot.y) * step(vSkin, 0.5);
  float grain = fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(0.06711056, 0.00583715))));
  if (open > grain + 0.02) discard;
}
#endif
vec3 kitTone = vTone;
#ifndef KIT_PEEK
kitTone = mix(kitTone, vec3(dot(kitTone, vec3(0.2126, 0.7152, 0.0722))), 0.42);
#endif
vec3 kitGlow = vec3(0.0);
vec2 leafGrain = fwidth(vLeaf);
if (vSkin > ${LEAF_SKIN - 0.5}) {
  float blur = max(leafGrain.x, leafGrain.y);
  vec4 leaf = leafCard(vLeaf, int(vCard.x), vCard.y, blur);
  if (leaf.x < 0.0) discard;
  leafLit = 1.0;
  leafTilt = leaf.zw;
  kitTone *= mix(leaf.y, 0.96, smoothstep(0.16, 0.4, blur));
  kitTone *= mix(vec3(0.92, 0.97, 0.9), vec3(1.08, 1.04, 0.96), fract(vSeed * 7.0));
  kitGlow += vec3(0.004, 0.011, 0.016) * uNight;
} else if (vSkin > 0.5 && vSkin < ${BARKS.leafy - 0.5}) {
  kitTone = barkTone(kitTone, int(vSkin), vSpot, vNormal * mat3(viewMatrix));
} else if (vCode > ${MATTE_CODE}.5 && vCode < ${MATTE_CODE + 15}.5) {
  float speck = hash21(floor(gl_FragCoord.xy));
  if (vSkin > 0.5 && (distance(cameraPosition, vSpot) < 7.0 + 3.0 * speck || vState * 1.5 > speck)) discard;
  vec3 facing = abs(vNormal * mat3(viewMatrix));
  vec2 bed = facing.y > max(facing.x, facing.z) ? vSpot.xz : facing.x > facing.z ? vSpot.zy : vSpot.xy;
  float grainSize = length(fwidth(bed)) * 7.0;
  kitTone *= mix(leafage(bed * 7.0), 0.92, smoothstep(0.35, 0.9, grainSize));
}
float isGlass = step(99.5, vCode) * step(vCode, 199.5);
float isChrome = step(${CHROME_CODE}.0 - 0.5, vCode) * step(vCode, ${CHROME_CODE}.0 + 0.5);
float isSignal = step(${LAMP_CODES.parked}.0 - 0.5, vCode) * step(vCode, ${LAMP_CODES.right}.0 + 0.5);
float isLamp = step(${LAMP_CODES.right}.0 + 0.5, vCode) * step(vCode, 224.5);
float isPaint = step(224.5, vCode) * step(vCode, 239.5);
float isTinted = step(${PAINT_CODE}.0 - 0.5, vCode) * isPaint;
kitTone *= mix(vec3(1.0), vTint, isTinted);
if (isPaint + isChrome > 0.5) {
  vec3 outward = normalize(vNormal * mat3(viewMatrix));
  vec3 sight = normalize(vSpot - cameraPosition);
  float mirrored = reflect(sight, outward).y;
  float daylight = 1.0 - uNight * 0.86;
  float above = smoothstep(-0.05, 0.07, mirrored);
  if (isChrome > 0.5) {
    vec3 seen = mix(vec3(0.13, 0.16, 0.24), mix(vec3(1.0), uSkyTone, smoothstep(0.1, 0.75, mirrored)), above);
    kitGlow += seen * kitTone * daylight * 0.62;
    kitTone *= 0.3;
  } else {
    float rim = pow(1.0 - abs(dot(sight, outward)), 4.0);
    kitGlow += mix(vec3(1.0), uSkyTone, 0.6) * above * (0.035 + rim * 0.5) * daylight;
  }
}
if (isSignal > 0.5) {
  float dusk = smoothstep(0.2, 0.55, uNight) * mod(vState, 2.0);
  float isOn = mod(floor(vState / exp2(vCode - ${LAMP_CODES.parked}.0) + 0.01), 2.0);
  float level = vCode < ${LAMP_CODES.parked}.5 ? dusk * 1.7 : vCode < ${LAMP_CODES.brake}.5 ? max(isOn * 0.95, dusk * 0.35) : isOn * 1.05;
  kitTone *= 0.85;
  kitGlow += kitTone * (level + 0.12) * uGlow;
}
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
#ifdef KIT_LAMPLIT
kitGlow += kitTone * vec3(1.0, 0.84, 0.64) * mix(0.36, 0.66, uNight);
#endif
diffuseColor.rgb = kitTone;
`;

export type KitSetting = "office" | "street" | "shop";

function createKitMaterial(setting: KitSetting): THREE.MeshStandardMaterial {
  const material = new THREE.MeshStandardMaterial({ roughness: 0.82, metalness: 0, side: THREE.DoubleSide });
  if (setting !== "office") material.defines = { ...material.defines, KIT_PEEK: 1 };
  if (setting === "shop") material.defines = { ...material.defines, KIT_LAMPLIT: 1 };
  material.customProgramCacheKey = () => `world-kit-${setting}`;
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, kitUniforms, windUniforms, footfallUniforms);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", `#include <common>\n${VERTEX_HEAD}`)
      .replace("#include <beginnormal_vertex>", "vec3 objectNormal = facing.xyz;")
      .replace("#include <worldpos_vertex>", "vec4 worldPosition = vec4(kitSpot, 1.0);")
      .replace("#include <project_vertex>", VERTEX_PROJECT);
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>\n${FRAGMENT_HEAD}`)
      .replace("#include <color_fragment>", FRAGMENT_COLOR)
      .replace("#include <normal_fragment_begin>", LEAF_NORMAL_GLSL)
      .replace("#include <lights_physical_pars_fragment>", THREE.ShaderChunk.lights_physical_pars_fragment.replace(LEAF_LIGHT.plain, LEAF_LIGHT.through))
      .replace("#include <lights_physical_fragment>", `#include <lights_physical_fragment>\n${LEAF_GLOSS_GLSL}`)
      .replace("#include <emissivemap_fragment>", "totalEmissiveRadiance += kitGlow;");
  };
  return material;
}

const materials: Readonly<Record<KitSetting, THREE.Material>> = { office: createKitMaterial("office"), street: createKitMaterial("street"), shop: createKitMaterial("shop") };
const casterDepth = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide });
casterDepth.defines = { KIT_CASTER: 1 };
casterDepth.customProgramCacheKey = () => "world-kit-caster";
casterDepth.onBeforeCompile = (shader) => {
  Object.assign(shader.uniforms, windUniforms, footfallUniforms);
  shader.vertexShader = shader.vertexShader.replace("#include <common>", `#include <common>\n${VERTEX_HEAD}`).replace("#include <project_vertex>", VERTEX_PROJECT);
  shader.fragmentShader = shader.fragmentShader
    .replace("#include <common>", `#include <common>\n${LEAF_FRAGMENT_GLSL}`)
    .replace("#include <alphatest_fragment>", `if (vSkin > ${LEAF_SKIN - 0.5} && leafCard(vLeaf, int(vCard.x), vCard.y, 0.03).x < 0.0) discard;`);
};

const position = new THREE.Vector3();
const rotation = new THREE.Quaternion();
const scaling = new THREE.Vector3();
const turn = new THREE.Euler(0, 0, 0, "YXZ");
const matrix = new THREE.Matrix4();
const tint = new THREE.Color();
const livery = new THREE.Vector4();
const outlook = new THREE.Vector3();
const sight = new THREE.Vector3();

function composeMatrix(p: Placement): THREE.Matrix4 {
  position.set(p.x, p.y, p.z);
  rotation.setFromEuler(turn.set(p.pitch ?? 0, p.rotY, p.roll ?? 0));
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
  mesh.frustumCulled = false;
  mesh.userData.sharedMaterial = true;
  const ids = new Map(geometries.map(({ name, geometry }) => [name, mesh.addGeometry(geometry)]));
  return { mesh, ids };
}

interface Crown {
  readonly center: THREE.Vector3;
  readonly radius: THREE.Vector3;
}

interface Grown {
  readonly id: number;
  readonly foot: THREE.Vector3;
  readonly levels: readonly number[];
  readonly crown: Crown;
  thinned: number;
}

function measureCrown(geometry: THREE.BufferGeometry, p: Placement): Crown {
  if (!geometry.boundingBox) geometry.computeBoundingBox();
  const { min, max } = geometry.boundingBox!;
  const center = new THREE.Vector3((min.x + max.x) / 2, THREE.MathUtils.lerp(min.y, max.y, 0.6), (min.z + max.z) / 2).applyMatrix4(composeMatrix(p));
  return { center, radius: new THREE.Vector3().subVectors(max, min).multiplyScalar(0.45).multiply(scaling) };
}

function coverOf({ center, radius }: Crown, eye: THREE.Vector3, focus: THREE.Vector3): number {
  outlook.subVectors(eye, center).divide(radius);
  sight.subVectors(focus, center).divide(radius).sub(outlook);
  const nearest = THREE.MathUtils.clamp(-outlook.dot(sight) / sight.lengthSq(), 0, 1);
  return 1 - THREE.MathUtils.smoothstep(outlook.addScaledVector(sight, nearest).length(), 0.8, 1.15);
}

export class KitBatch {
  readonly root = new THREE.Group();
  readonly #mesh: THREE.BatchedMesh;
  readonly #caster: THREE.BatchedMesh | null;
  readonly #casterIds: (number | null)[];
  readonly #ids: ReadonlyMap<string, number>;
  readonly #grown: readonly Grown[];
  readonly #seenFrom = new THREE.Vector3(Infinity, 0, 0);

  constructor(kit: Kit, placements: readonly Placement[], setting: KitSetting | THREE.Material, spares: readonly string[] = []) {
    const used = [...new Set([...placements.map((p) => p.asset), ...spares])].flatMap((asset) => LEVELS.map(({ suffix }) => asset + suffix)).flatMap((name) => {
      const geometry = kit.get(name);
      return geometry ? [{ name, geometry }] : [];
    });
    const { mesh, ids } = buildMesh(used, placements.length, typeof setting === "string" ? materials[setting] : setting);
    mesh.receiveShadow = true;
    this.#grown = placements.flatMap((p) => {
      const levels = LEVELS.map(({ suffix }) => ids.get(p.asset + suffix)).filter((level) => level !== undefined);
      const id = mesh.addInstance(levels[0]!);
      mesh.setMatrixAt(id, composeMatrix(p));
      mesh.setColorAt(id, tint.set(p.tint ?? 0xffffff));
      return levels.length > 1 ? [{ id, foot: new THREE.Vector3(p.x, p.y, p.z), levels, crown: measureCrown(kit.get(p.asset + LEVEL_SUFFIXES[1])!, p), thinned: 0 }] : [];
    });
    this.#mesh = mesh;
    this.#ids = ids;
    this.root.add(mesh);

    const casting = placements.filter((p) => !p.isShadowless);
    if (casting.length === 0) {
      this.#caster = null;
      this.#casterIds = [];
      return;
    }
    const casters = [...new Set(casting.map((p) => p.asset))].map((name) => ({ name, geometry: kit.get(name + SHADOW_SUFFIX) ?? kit.get(name + LEVEL_SUFFIXES[0]) ?? kit.get(name)! }));
    const shadow = buildMesh(casters, casting.length, casterDepth);
    shadow.mesh.castShadow = true;
    shadow.mesh.customDepthMaterial = casterDepth;
    shadow.mesh.layers.set(SHADOW_ONLY_LAYER);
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

  lookFrom(eye: THREE.Vector3): void {
    if (this.#seenFrom.distanceTo(eye) < STEP_BETWEEN_CHECKS) return;
    this.#seenFrom.copy(eye);
    for (const { id, foot, levels } of this.#grown) {
      const distance = foot.distanceTo(eye);
      const level = levels[LEVELS.findLastIndex(({ from }) => distance >= from)]!;
      if (this.#mesh.getGeometryIdAt(id) !== level) this.#mesh.setGeometryIdAt(id, level);
    }
  }

  clearSight(eye: THREE.Vector3, focus: THREE.Vector3, isCloseUp: boolean): void {
    for (const tree of this.#grown) {
      const thinned = isCloseUp ? 0 : Math.round(coverOf(tree.crown, eye, focus) * THINNING_STEPS) / THINNING_STEPS;
      if (thinned === tree.thinned) continue;
      tree.thinned = thinned;
      this.#mesh.getColorAt(tree.id, livery);
      livery.w = 1 + thinned;
      this.#mesh.setColorAt(tree.id, livery);
    }
  }

  move(index: number, placement: Placement): void {
    this.#mesh.setMatrixAt(index, composeMatrix(placement));
  }

  reshape(index: number, asset: string): void {
    this.#mesh.setGeometryIdAt(index, this.#ids.get(asset)!);
  }

  signal(index: number, color: number, state: number): void {
    tint.set(color);
    this.#mesh.setColorAt(index, livery.set(tint.r, tint.g, tint.b, 1 + state));
  }

  pose(index: number, place: THREE.Matrix4): void {
    matrix.copy(place).scale(scaling.setScalar(KIT_UNIT));
    this.#mesh.setMatrixAt(index, matrix);
    this.#caster!.setMatrixAt(this.#casterIds[index]!, matrix);
  }

  dispose(): void {
    this.#mesh.dispose();
    this.#caster?.dispose();
  }
}
