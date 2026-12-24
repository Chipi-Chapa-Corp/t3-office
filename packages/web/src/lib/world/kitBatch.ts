import * as THREE from "three";
import { type Customer, type Kit, KitMesh, NOTHING_ID, type Sketched } from "./kitMesh.ts";
import { SHADOW_ONLY_LAYER } from "../render/drawBatch.ts";
import { BARK_GLSL, LEAF_CENTER_GLSL, LEAF_FRAGMENT_GLSL, LEAF_LIGHT, LEAF_NORMAL_GLSL, LEAF_SPREAD_GLSL, LEAF_VERTEX_GLSL, FADE, THINNING } from "./foliageShader.ts";
import { BARKS, BRANCH_SKIN, DRIFT_SKIN, KIT_UNIT, LEAF_SKIN, LEVEL_SUFFIXES, MATTE_CODE, nearOf, type PackedGood, SHADOW_SUFFIX, STILL_LEAF } from "./kitFormat.ts";
import type { Placement } from "./plan.ts";
import { type Crown, coverOf, crownOf, trunkCoverOf } from "./crownCover.ts";
import { CLOSE_UP, CUTAWAY_GLSL, cutawayUniforms } from "./cutaway.ts";
import { CHROME_CODE, LAMP_CODES, PAINT_CODE } from "./sculptor.ts";
import { HOUSE_LIGHTS_GLSL, houseLights } from "./houseLights.ts";
import { FOOTFALL_GLSL, footfallUniforms } from "./footfall.ts";
import { DRY, WETNESS_GLSL, soakBy } from "./wetness.ts";
import { COAT_GLSL, isCoated } from "./vehicles/coat.ts";
import { WIND_GLSL, windUniforms } from "./wind.ts";

const RESORT_AFTER = 2;
const SHARP_WITHIN = 9;
const ROOFS: ReadonlySet<string> = new Set(["wisteria_gate"]);
const PLANT_LEVELS = [{ suffix: "", from: 0 }, ...LEVEL_SUFFIXES.map((suffix, i) => ({ suffix, from: THINNING[i]!.gone + RESORT_AFTER }))];
const PROP_LEVELS = [{ suffix: "", from: 0 }, { suffix: LEVEL_SUFFIXES[1], from: 42 }];

const DARK = 4096;

export const kitUniforms = {
  uNight: { value: 0 },
  uWet: { value: 0 },
  uSkyHour: { value: 0 },
  uGlow: { value: 1 },
  uClock: { value: 610 },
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
flat varying vec3 vFoot;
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
vFoot = foot;
#endif
${LEAF_CENTER_GLSL}
vec3 spot = (batchingMatrix * vec4(center, 1.0)).xyz;
if (skin > 0.5) spot += growApart(spot, foot, vSeed);
vSpot = spot;
float swayCode = max(0.0, vCode - ${MATTE_CODE}.0);
float bendable = isCard > 0.5 ? mod(swayCode - 1.0, 5.0) / 4.0 : max(0.0, swayCode - ${STILL_LEAF}.0) / ${15 - STILL_LEAF}.0;
if (skin > 0.5) spot += leanInWind(spot, foot, bendable, vSeed);
else if (bendable > 0.0) spot += swayIn(gustAt(spot.xz), spot.xz, vSeed) * bendable * 0.36;
if (bendable > 0.0) {
  vec3 parted = partAround(spot, 0.95) * min(1.0, bendable * 5.0);
  spot.xz += parted.xy * 0.22;
  float isLow = 1.0 - smoothstep(0.8, 1.3, spot.y - foot.y);
  spot.y = mix(spot.y, foot.y + 0.1, min(1.0, length(parted.xy)) * 0.72 * isLow);
  spot += sin(uWindTime * 26.0 + spot.yzx * 9.0) * 0.045 * parted.z;
}
${LEAF_SPREAD_GLSL}
#ifndef KIT_CASTER
if (skin < 0.5 && ${isCoated("vState")}) vLeaf = vec2(center.z + center.x * 0.35, center.y + center.x * 0.8) * ${KIT_UNIT}.0;
#endif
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
flat varying vec3 vFoot;
flat varying float vState;
uniform float uNight;
uniform float uGlow;
uniform vec3 uSkyTone;
uniform bool uIsPeekable;
uniform float uPaleness;
uniform float uLamplight;
${CUTAWAY_GLSL}
${HOUSE_LIGHTS_GLSL}
const float BEYOND_PEEK = 1000.0;
${LEAF_FRAGMENT_GLSL}
${BARK_GLSL}
${WETNESS_GLSL}
${COAT_GLSL}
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
float whole = wholeness(vState) * step(vSkin, 0.5);
bool isHidden = whole > 0.5 ? shareGone(whole) > peekGrain() : isCutAway(vec3(vSpot.x, max(vSpot.y, vFoot.y), vSpot.z), vSkin > 0.5 || vState < -0.5 ? BEYOND_PEEK : 0.15, stopAt(vSpot), 1.0);
if (isHidden && uIsPeekable) discard;
vec3 kitTone = mix(vTone, vec3(dot(vTone, vec3(0.2126, 0.7152, 0.0722))), uPaleness);
vec3 kitGlow = vec3(0.0);
float warmth = 0.0;
vec2 leafGrain = fwidth(vLeaf);
if (vSkin > ${DRIFT_SKIN - 0.5}) {
  float blur = max(leafGrain.x, leafGrain.y);
  vec4 leaf = leafCard(vLeaf, int(vCard.x), vCard.y, blur);
  if (leaf.x < 0.0) discard;
  leafLit = 1.0;
  leafTilt = leaf.zw;
  kitTone *= mix(leaf.y, 0.96, smoothstep(0.16, 0.4, blur));
  kitTone *= mix(vec3(0.92, 0.97, 0.9), vec3(1.08, 1.04, 0.96), fract(vSeed * 7.0));
  kitGlow += vec3(0.004, 0.011, 0.016) * uNight;
} else if (vSkin > 0.5 && abs(vSkin - ${BARKS.leafy}.0) > 0.5) {
  if (isSlimmed(normalize(vNormal), normalize(vViewPosition), vSpot.y - vFoot.y)) discard;
  kitTone = barkTone(kitTone, int(vSkin) % ${BRANCH_SKIN}, vSpot, vNormal * mat3(viewMatrix)) * (1.0 + 0.7 * max(vFade.x, vFade.y));
} else if (vCode > ${MATTE_CODE}.5 && vCode < ${MATTE_CODE + 15}.5) {
  if (vSkin > 0.5 && isFolded(dot(normalize(vNormal), normalize(vViewPosition)), length(vViewPosition))) discard;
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
if (vSkin < 0.5 && ${isCoated("vState")}) {
  float mud = mudOn(filthOf(vState), vLeaf, vSpot.y - vFoot.y);
  float lather = latherOn(vState, vLeaf);
  kitTone = mix(mix(kitTone, mudTone(vLeaf), mud), latherTone(vLeaf), lather);
  kitGlow *= (1.0 - mud) * (1.0 - lather);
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
kitGlow += kitTone * isLamp * (0.32 + uNight * 1.35) * uGlow * (1.0 - mod(floor(max(vState, 0.0) / ${DARK}.0), 2.0));
if (fract(vState) > 0.0) {
  float edge = pow(1.0 - abs(dot(normalize(vSpot - cameraPosition), normalize(vNormal * mat3(viewMatrix)))), 2.0);
  kitGlow += fract(vState) * (kitTone * 0.42 + vec3(1.0, 0.5, 0.12) * edge * 1.3) * mix(1.0, 0.7, uNight);
}
float houseLight = mix(1.0, houseLightAt(vSpot.xz), uLamplight);
kitGlow = (kitGlow + kitTone * vec3(1.0, 0.8, 0.56) * mix(0.44, 0.4, uNight) * uLamplight) * houseLight;
kitTone *= mix(uUnlitTone, 1.0, houseLight);
warmth = 0.9 * uLamplight;
float isInside = isSeenThroughCut(vSpot) * step(whole + vSkin, 0.5) * step(dot(normalize(vNormal), normalize(vViewPosition)), -0.08);
kitTone *= mix(vec3(1.0), CUT_SHADE, isInside);
kitGlow *= 1.0 - isInside;
diffuseColor.rgb = kitTone;
`;

export const UNCUT = -1;
export type KitSetting = "office" | "street" | "shop" | "sheltered";

function createKitMaterial(setting: KitSetting): THREE.MeshStandardMaterial {
  const material = new THREE.MeshStandardMaterial({ roughness: 0.82, metalness: 0, side: THREE.DoubleSide });
  const settingUniforms = {
    uIsPeekable: { value: setting !== "office" },
    uPaleness: { value: setting === "office" ? 0.42 : 0 },
    uLamplight: { value: setting === "shop" ? 1 : 0 },
    uWet: setting === "street" ? kitUniforms.uWet : DRY,
  };
  material.customProgramCacheKey = () => "world-kit";
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, kitUniforms, settingUniforms, cutawayUniforms, houseLights, windUniforms, footfallUniforms);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", `#include <common>\n${VERTEX_HEAD}`)
      .replace("#include <beginnormal_vertex>", "vec3 objectNormal = facing.xyz;")
      .replace("#include <worldpos_vertex>", "vec4 worldPosition = vec4(kitSpot, 1.0);")
      .replace("#include <project_vertex>", VERTEX_PROJECT);
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `${LEAF_LIGHT}#include <common>\n${FRAGMENT_HEAD}`)
      .replace("#include <color_fragment>", FRAGMENT_COLOR)
      .replace("#include <normal_fragment_begin>", LEAF_NORMAL_GLSL)
      .replace("#include <emissivemap_fragment>", `totalEmissiveRadiance += kitGlow;\nstyleLit += warmth;${soakBy("step(0.0, dot(normal, vViewPosition)) * (1.0 - leafLit)", "vFoot.xz", "woodOf(vTone) * (1.0 - isPaint) * step(isChrome + isGlass, 0.5)")}`);
  };
  return material;
}

export const kitMaterials: Readonly<Record<KitSetting, THREE.Material>> = { office: createKitMaterial("office"), street: createKitMaterial("street"), shop: createKitMaterial("shop"), sheltered: createKitMaterial("sheltered") };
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
const WHITE = new THREE.Color(0xffffff);

export function composeMatrix(p: Placement, unit = KIT_UNIT): THREE.Matrix4 {
  position.set(p.x, p.y, p.z);
  rotation.setFromEuler(turn.set(p.pitch ?? 0, p.rotY, p.roll ?? 0));
  if (typeof p.scale === "number") scaling.setScalar(p.scale);
  else scaling.set(...p.scale);
  return matrix.compose(position, rotation, scaling.multiplyScalar(unit));
}

interface Form {
  readonly geometry: number;
  readonly levels: readonly { readonly geometry: number; readonly from: number }[];
  readonly bounds: THREE.Box3 | null;
  readonly shade: number;
}

function findForm(kit: Kit, asset: string): Form {
  const geometry = kit.idOf(asset);
  if (geometry === undefined) return { geometry: NOTHING_ID, levels: [], bounds: null, shade: NOTHING_ID };
  const isPlant = kit.idOf(asset + LEVEL_SUFFIXES[0]) !== undefined;
  const levels = (isPlant ? PLANT_LEVELS : PROP_LEVELS).flatMap(({ suffix, from }) => {
    const level = kit.idOf(asset + suffix);
    return level === undefined ? [] : [{ geometry: level, from }];
  });
  const coarsest = levels.at(-1)!.geometry;
  return {
    geometry,
    levels,
    bounds: isPlant ? kit.ranges[coarsest]!.boundingBox : null,
    shade: kit.idOf(asset + SHADOW_SUFFIX) ?? (isPlant ? coarsest : geometry),
  };
}

function createCaster(kit: Kit, count: number): KitMesh {
  const caster = new KitMesh(kit, count, casterDepth);
  caster.castShadow = true;
  caster.customDepthMaterial = casterDepth;
  caster.layers.set(SHADOW_ONLY_LAYER);
  return caster;
}

interface Detailed extends Pick<Form, "levels"> {
  readonly id: number;
  readonly foot: Placement;
}

interface Grown {
  readonly id: number;
  readonly crown: Crown;
  readonly steps: number;
  fade: number;
}

export interface Fixture {
  readonly root: THREE.Object3D;
  dispose(): void;
}

const LAID_PER_STEP = 80;

export class KitBatch implements Fixture, Customer, Sketched {
  readonly root = new THREE.Group();
  readonly #kit: Kit;
  readonly #mesh: KitMesh;
  readonly #caster: KitMesh | null;
  readonly #casterIds: (number | null)[] = [];
  readonly #forms = new Map<string, Form>();
  readonly #placements: readonly Placement[];
  readonly #detailed: Detailed[] = [];
  readonly #grown: Grown[] = [];
  readonly #awaited = new Map<number, string>();
  readonly #sketches = new Map<number, string>();
  readonly #sharp = new Set<number>();
  readonly #gaps = new Map<number, readonly PackedGood[]>();
  #wanted: readonly (readonly [asset: string, distance: number])[] = [];
  readonly #sortedFrom = new THREE.Vector3(Infinity, 0, 0);

  constructor(kit: Kit, placements: readonly Placement[], setting: KitSetting | THREE.Material, atOnce = placements.length) {
    const mesh = new KitMesh(kit, placements.length, typeof setting === "string" ? kitMaterials[setting] : setting);
    mesh.receiveShadow = true;
    const castingCount = placements.filter((p) => !p.isShadowless).length;
    const caster = castingCount > 0 ? createCaster(kit, castingCount) : null;
    this.#kit = kit;
    this.#placements = placements;
    this.#mesh = mesh;
    this.#caster = caster;
    if (placements.length > 0) this.root.add(mesh);
    if (caster) this.root.add(caster);
    this.lay(atOnce);
  }

  static *raise(kit: Kit, placements: readonly Placement[], setting: KitSetting): Generator<null, KitBatch> {
    const batch = new KitBatch(kit, placements, setting, 0);
    while (batch.lay(LAID_PER_STEP)) yield null;
    return batch;
  }

  lay(count: number): boolean {
    const laid = this.#casterIds.length;
    for (const placement of this.#placements.slice(laid, laid + count)) this.#casterIds.push(this.#put(placement));
    if (this.#casterIds.length < this.#placements.length) return true;
    this.fill();
    if (!this.isServed) this.#kit.await(this);
    return false;
  }

  get isServed(): boolean {
    return this.#awaited.size === 0 && this.#wanted.length === 0;
  }

  *wishesFrom(eye: THREE.Vector3): Generator<readonly [asset: string, distance: number]> {
    for (const [index, asset] of this.#awaited) yield [asset, this.#mesh.distanceTo(index, eye)];
    yield* this.#wanted;
  }

  sharpen(eye: THREE.Vector3): void {
    const wanted: (readonly [string, number])[] = [];
    for (const [index, asset] of this.#sketches) {
      const distance = this.#mesh.gapTo(index, eye);
      if (distance < SHARP_WITHIN === this.#sharp.has(index)) continue;
      if (this.#sharp.delete(index)) this.#show(index, asset);
      else if (!this.#showNear(index, asset)) wanted.push([nearOf(asset), distance]);
    }
    this.#wanted = wanted;
    if (wanted.length > 0) this.#kit.await(this);
  }

  #place(index: number, asset: string, geometry: number): void {
    this.#mesh.setGeometryIdAt(index, geometry);
    this.#sharp.delete(index);
    this.#gaps.delete(index);
    if (geometry === NOTHING_ID || !this.#kit.modelOf(asset).isSketch) {
      this.#sketches.delete(index);
      return;
    }
    this.#sketches.set(index, asset);
    this.#showNear(index, asset);
    this.#kit.sharpenWithin(this);
  }

  #showNear(index: number, asset: string): boolean {
    if (this.#kit.idOf(nearOf(asset)) === undefined) return false;
    this.#sharp.add(index);
    this.#show(index, nearOf(asset));
    return true;
  }

  #show(index: number, asset: string): void {
    this.#mesh.setGeometryIdAt(index, this.#kit.idOf(asset)!);
    const gaps = this.#gaps.get(index);
    if (gaps) this.#mesh.leaveOut(index, this.#sameGoods(gaps, index, asset));
  }

  #sameGoods(goods: readonly PackedGood[], index: number, asset: string): readonly PackedGood[] {
    const all = this.#kit.goodsOf(this.#sketches.get(index)!);
    return goods.map((good) => this.#kit.goodsOf(asset)[all.indexOf(good)]!);
  }

  fill(): void {
    this.#wanted = [];
    for (const [index, asset] of this.#awaited) {
      const { geometry, shade } = findForm(this.#kit, asset);
      if (geometry === NOTHING_ID) continue;
      this.#awaited.delete(index);
      this.#place(index, asset, geometry);
      const caster = this.#casterIds[index];
      if (this.#caster && caster !== null && caster !== undefined) this.#caster.setGeometryIdAt(caster, shade);
    }
  }

  refine(eye: THREE.Vector3): void {
    if (eye.distanceTo(this.#sortedFrom) < RESORT_AFTER) return;
    this.#sortedFrom.copy(eye);
    for (const { id, foot, levels } of this.#detailed) {
      if (this.#sharp.has(id)) continue;
      const distance = eye.distanceTo(foot);
      const { geometry } = levels.findLast(({ from }) => distance >= from)!;
      if (this.#mesh.getGeometryIdAt(id) !== geometry) this.#mesh.setGeometryIdAt(id, geometry);
    }
    if (this.#grown.length > 0) this.#mesh.drawNearestFirst(eye);
  }

  setVisible(index: number, isVisible: boolean): void {
    this.#mesh.setVisibleAt(index, isVisible);
    const caster = this.#casterIds[index];
    if (this.#caster && caster !== null && caster !== undefined) this.#caster.setVisibleAt(caster, isVisible);
  }

  clearSight(eye: THREE.Vector3, focus: THREE.Vector3): void {
    const isCloseUp = eye.distanceTo(focus) < CLOSE_UP;
    for (const tree of this.#grown) {
      const fade = isCloseUp ? 0 : Math.round(coverOf(tree.crown, eye, focus) * tree.steps) + Math.round(trunkCoverOf(tree.crown, eye, focus) * FADE.steps) * FADE.base;
      if (fade === tree.fade) continue;
      tree.fade = fade;
      this.#mesh.getColorAt(tree.id, livery);
      livery.w = 1 + fade;
      this.#mesh.setColorAt(tree.id, livery);
    }
  }

  leaveOut(index: number, goods: readonly PackedGood[]): void {
    this.#gaps.set(index, goods);
    const sketched = this.#sharp.has(index) ? this.#sketches.get(index)! : null;
    this.#mesh.leaveOut(index, sketched ? this.#sameGoods(goods, index, nearOf(sketched)) : goods);
    const caster = this.#casterIds[index];
    const geometry = sketched ? this.#kit.idOf(sketched) : this.#mesh.getGeometryIdAt(index);
    if (this.#caster && caster !== null && caster !== undefined && this.#caster.getGeometryIdAt(caster) === geometry) this.#caster.leaveOut(caster, goods);
  }

  move(index: number, placement: Placement, size = 1): void {
    this.#mesh.setMatrixAt(index, composeMatrix(placement).scale(scaling.setScalar(size)));
  }

  reshape(index: number, asset: string): void {
    const geometry = this.#kit.idOf(asset);
    if (geometry !== undefined) {
      this.#awaited.delete(index);
      this.#place(index, asset, geometry);
      return;
    }
    this.#awaited.set(index, asset);
    this.#kit.await(this);
  }

  signal(index: number, color: number, state: number): void {
    tint.set(color);
    this.#mesh.setColorAt(index, livery.set(tint.r, tint.g, tint.b, 1 + state));
  }

  shine(index: number, strength: number): void {
    this.#mesh.getColorAt(index, livery);
    livery.w = Math.floor(livery.w) + strength;
    this.#mesh.setColorAt(index, livery);
  }

  darken(index: number, isDark: boolean): void {
    this.#mesh.getColorAt(index, livery);
    livery.w = 1 + (isDark ? DARK : 0) + (livery.w % 1);
    this.#mesh.setColorAt(index, livery);
  }

  pose(index: number, place: THREE.Matrix4): void {
    matrix.copy(place).scale(scaling.setScalar(KIT_UNIT));
    this.#mesh.setMatrixAt(index, matrix);
    const caster = this.#casterIds[index];
    if (this.#caster && caster !== null && caster !== undefined) this.#caster.setMatrixAt(caster, matrix);
  }

  dispose(): void {
    this.#kit.forget(this);
    this.#kit.leaveBlurred(this);
    this.#mesh.dispose();
    this.#caster?.dispose();
  }

  #put(placement: Placement): number | null {
    const { asset, tint: paint, isShadowless } = placement;
    let form = this.#forms.get(asset);
    if (!form) this.#forms.set(asset, (form = findForm(this.#kit, asset)));
    const { geometry, levels, bounds, shade } = form;
    const spot = composeMatrix(placement);
    const id = this.#mesh.addInstance(geometry);
    if (geometry === NOTHING_ID) this.#awaited.set(id, asset);
    else this.#place(id, asset, geometry);
    this.#mesh.setMatrixAt(id, spot);
    this.#mesh.setColorAt(id, paint === undefined ? WHITE : tint.set(paint));
    if (levels.length > 1) this.#detailed.push({ id, foot: placement, levels });
    if (bounds) this.#grown.push({ id, crown: crownOf(bounds, spot), steps: ROOFS.has(asset) ? FADE.entire : FADE.steps, fade: 0 });
    if (!this.#caster || isShadowless) return null;
    const shadow = this.#caster.addInstance(shade);
    this.#caster.setMatrixAt(shadow, spot);
    return shadow;
  }
}
