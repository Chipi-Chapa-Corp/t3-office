import * as THREE from "three";
import type { RaisedBlock } from "./architecture.ts";
import { BOARDS } from "./cityPlan.ts";
import { cutawayUniforms } from "./cutaway.ts";
import { householdUniforms } from "./households.ts";
import { houseLights } from "./houseLights.ts";
import { FACADE, FACADE_COLOR, FACADE_HEAD, NIGHT } from "./facadeShader.ts";
import { shopGlass } from "./glass.ts";
import { onRelease } from "../releases.ts";
import { type Fixture, kitUniforms } from "./kitBatch.ts";
import { MASONRY_UNIT, UNPACK_PLAN } from "./masonry.ts";
import { CLOSE_REACH, MIDWAY_REACH, type PackedMasonry, type PackedOutline, UNPACK_WALL } from "./quadStore.ts";
import { DRY, soakBy } from "./wetness.ts";
import { patternUniforms } from "./patterns/patternTextures.ts";
import { WAVE_GLSL, WIND_GLSL, windUniforms } from "./wind.ts";
import { WINDOW_VERTEX_GLSL } from "./windows.ts";

const SIGN_HEIGHT = 64;
const SIGN_WIDTH = 512;
const DIGIT_WIDTH = SIGN_WIDTH / 10;
const VALANCE = 0.2;

function paintSigns(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = SIGN_WIDTH;
  canvas.height = SIGN_HEIGHT * (BOARDS.length + 1);
  const context = canvas.getContext("2d")!;
  context.fillStyle = "#000";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.fillStyle = "#fff";
  context.textAlign = "center";
  context.textBaseline = "middle";
  BOARDS.forEach((board, row) => {
    context.font = `800 ${SIGN_HEIGHT * 0.72}px Georgia, "Times New Roman", serif`;
    context.letterSpacing = "10px";
    context.fillText(board, SIGN_WIDTH / 2, SIGN_HEIGHT * (row + 0.54), SIGN_WIDTH * 0.86);
  });
  context.font = `800 ${SIGN_HEIGHT * 0.8}px "Helvetica Neue", Arial, sans-serif`;
  context.letterSpacing = "0px";
  for (let digit = 0; digit < 10; digit += 1) context.fillText(String(digit), DIGIT_WIDTH * (digit + 0.5), SIGN_HEIGHT * (BOARDS.length + 0.54));
  const texture = new THREE.CanvasTexture(canvas);
  texture.anisotropy = 4;
  return texture;
}

const VERTEX_HEAD = `
attribute vec4 wall;
attribute vec4 style;
attribute vec4 plan;
varying vec4 vWall;
flat varying vec4 vStyle;
flat varying vec4 vPlan;
varying vec3 vSpot;
flat varying vec3 vFace;
${WIND_GLSL}
${WAVE_GLSL}
uniform float uNight;
float whimOf(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
${WINDOW_VERTEX_GLSL}
`;

const VERTEX_BODY = `
#include <begin_vertex>
vec3 shown = style.rgb / 255.0;
vWall = wall ${UNPACK_WALL};
vStyle = vec4(mix(pow((shown + 0.055) / 1.055, vec3(2.4)), shown / 12.92, step(shown, vec3(0.04045))), style.w);
vPlan = plan ${UNPACK_PLAN};
vSpot = (modelMatrix * vec4(position, 1.0)).xyz;
vFace = normal;
int night = int(style.w + 0.5);
int kind = night % ${NIGHT.drowsy};
if (kind == ${FACADE.pane}) fitWindow(vWall.zw, vPlan, night - kind == ${NIGHT.drowsy});
bool isCloth = kind == ${FACADE.cloth};
bool isSmoke = kind == ${FACADE.smoke};
if (isCloth || kind == ${FACADE.awning}) {
  vec2 share = vWall.xy / vWall.zw;
  float hem = isCloth ? 1.0 - vPlan.z - share.y * vPlan.y : 1.0 - share.y;
  float edge = 0.05 * hem;
  float slack = isCloth ? 0.34 * hem : vPlan.x < 0.5 ? edge * (1.0 - share.x) : vWall.w < ${VALANCE} ? 0.05 + 0.07 * hem : edge;
  float gust = gustAt(vSpot.xz);
  if (isCloth) {
    vSpot += vFace * sin(waveOf(vSpot.xz, uWindTime) - 3.0 * hem) * hem * (0.025 + 0.1 * gust);
    vWall.z = hem;
  }
  vSpot += swayIn(gust, vSpot.xz, 0.4) * slack;
} else if (isSmoke) {
  vec3 pot = vSpot;
  vec2 corner = vWall.xy / vWall.zw;
  float seed = vPlan.w;
  float age = fract(uWindTime / 6.4 + vPlan.z);
  float shift = uWindTime / 80.0 + seed * 9.0;
  float fire = smoothstep(0.0, 0.06, mix(0.45, 0.95, uNight) - whimOf(vec2(floor(shift), seed))) * smoothstep(0.0, 0.05, fract(shift)) * (1.0 - smoothstep(0.95, 1.0, fract(shift)));
  float nearness = smoothstep(${MIDWAY_REACH}.0, ${MIDWAY_REACH - 14}.0, distance(pot, cameraPosition));
  vec2 drift = vec2(0.82, 0.57) * age;
  float gust = gustAt(pot.xz + drift * 3.0);
  vSpot.y += age * (3.4 - 1.3 * gust) * vPlan.x;
  vSpot.xz += drift * sqrt(age) * (0.5 + 2.8 * gust) * vPlan.x;
  float puff = fire * nearness * vPlan.x * mix(0.34, 1.15, sqrt(age)) * smoothstep(0.0, 0.08, age) * (1.0 - smoothstep(0.6, 1.0, age));
  vec2 aside = (corner - 0.5) * puff;
  vSpot = puff == 0.0 ? modelMatrix[3].xyz : vSpot + vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]) * aside.x + vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]) * aside.y;
  vWall = vec4(corner, age, fract(seed * 7.0 + vPlan.z));
}
if (isCloth || isSmoke || kind == ${FACADE.awning}) transformed = (vSpot - modelMatrix[3].xyz) / modelMatrix[0][0];
`;

const signs = { value: null as THREE.Texture | null };
onRelease(() => (signs.value = null));

export type FacadeSetting = "outdoors" | "indoors";

function createFacadeMaterial(setting: FacadeSetting): THREE.MeshStandardMaterial {
  const material = new THREE.MeshStandardMaterial({ roughness: 0.84, metalness: 0, side: THREE.DoubleSide });
  material.customProgramCacheKey = () => "world-facade";
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, kitUniforms, cutawayUniforms, houseLights, windUniforms, patternUniforms, householdUniforms, { uSigns: signs, uWet: setting === "outdoors" ? kitUniforms.uWet : DRY });
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", `#include <common>\n${VERTEX_HEAD}`)
      .replace("#include <begin_vertex>", VERTEX_BODY);
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>\n${FACADE_HEAD}`)
      .replace("#include <color_fragment>", FACADE_COLOR)
      .replace("#include <emissivemap_fragment>", `totalEmissiveRadiance += glow;\nstyleLit += warmth;${soakBy(`float(kind < ${FACADE.inside})`, "vec2(0.0)", "0.0")}`)
      .replace("#include <fog_fragment>", "#include <fog_fragment>\ngl_FragColor.rgb += beam * smoothstep(fogNear, fogFar, vFogDepth);");
  };
  return material;
}

export const facadeMaterials: Readonly<Record<FacadeSetting, THREE.Material>> = { outdoors: createFacadeMaterial("outdoors"), indoors: createFacadeMaterial("indoors") };
const casterMaterial = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, side: THREE.DoubleSide });


const eye = new THREE.Vector3();

function wrap({ position, normal, index, center, radius }: PackedOutline): THREE.BufferGeometry {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(position, 4));
  geometry.setAttribute("normal", new THREE.BufferAttribute(normal, 4, true));
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(...center), radius);
  return geometry.setIndex(new THREE.BufferAttribute(index, 1));
}

function wrapFacades({ wall, style, plan, index, shown, ...outline }: PackedMasonry, setting: FacadeSetting): THREE.Mesh {
  const geometry = wrap({ ...outline, index });
  geometry.setAttribute("wall", new THREE.BufferAttribute(wall, 4));
  geometry.setAttribute("style", new THREE.BufferAttribute(style, 4));
  geometry.setAttribute("plan", new THREE.BufferAttribute(plan, 4));
  const mesh = new THREE.Mesh(geometry, facadeMaterials[setting]);
  mesh.receiveShadow = true;
  const { center, radius } = geometry.boundingSphere!;
  mesh.onBeforeRender = (_renderer, _scene, camera) => {
    const gap = mesh.localToWorld(eye.copy(center)).distanceTo(camera.position) - radius * MASONRY_UNIT;
    geometry.setDrawRange(0, shown[gap < CLOSE_REACH ? 0 : gap < MIDWAY_REACH ? 1 : 2]);
  };
  return mesh;
}

function wrapBlock({ x, z, stone, glass, shade }: RaisedBlock, setting: FacadeSetting): THREE.Mesh[] {
  const caster = new THREE.Mesh(wrap(shade), casterMaterial);
  caster.castShadow = true;
  const parts = [wrapFacades(stone, setting), caster, new THREE.Mesh(wrap(glass), shopGlass)].filter(({ geometry }) => geometry.index!.count > 0);
  for (const part of parts) {
    part.position.set(x, 0, z);
    part.scale.setScalar(MASONRY_UNIT);
    part.userData.sharedMaterial = true;
  }
  return parts;
}

export function wrapTown(blocks: readonly RaisedBlock[], setting: FacadeSetting = "outdoors"): Fixture {
  signs.value ??= paintSigns();
  const parts = blocks.flatMap((block) => wrapBlock(block, setting));
  const root = new THREE.Group();
  if (parts.length > 0) root.add(...parts);
  return {
    root,
    dispose() {
      for (const { geometry } of parts) geometry.dispose();
    },
  };
}
