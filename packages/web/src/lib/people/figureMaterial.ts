import * as THREE from "three";
import { CAT_BONES } from "../cat/anatomy.ts";
import { ACCENTS_FROM, BONES, FABRICS, type Fabric, FIGURE_UNIT } from "./form.ts";

const ACCENT_TEXELS = 2;
export const ACCENT_START = Math.max(BONES.length, CAT_BONES.length) * 3;
export const ROW_TEXELS = ACCENT_START + ACCENT_TEXELS;

const isFabric = (name: Fabric) => `(abs(fabric - ${FABRICS.indexOf(name)}.0) < 0.5)`;

const SKINNING_HEAD = `
attribute vec4 skin;
uniform highp sampler2D uBones;
mat4 boneAt(float bone, int person) {
  int x = int(bone + 0.5) * 3;
  return transpose(mat4(texelFetch(uBones, ivec2(x, person), 0), texelFetch(uBones, ivec2(x + 1, person), 0), texelFetch(uBones, ivec2(x + 2, person), 0), vec4(0.0, 0.0, 0.0, 1.0)));
}
`;

const SKINNING = `
int person = int(getIndirectIndex(gl_DrawID) + 0.5);
mat4 bend = boneAt(skin.x, person) * (1.0 - skin.z / 255.0) + boneAt(skin.y, person) * (skin.z / 255.0);
`;

const POSITION = `vec3 transformed = (bend * vec4(position * ${FIGURE_UNIT}.0, 1.0)).xyz;`;

const FRAGMENT_HEAD = `
uniform float uNight;
varying vec3 vTone;
varying vec2 vCloth;
flat varying float vCode;
flat varying vec3 vAccent;
flat varying float vDry;
float band(float x, float width) {
  float edge = fwidth(x);
  float saw = abs(fract(x) - 0.5) * 2.0;
  return mix(smoothstep(width + edge * 2.0, width - edge * 2.0, saw), width, smoothstep(0.35, 0.9, edge));
}
`;

const FRAGMENT_COLOR = `
float fabric = mod(vCode, ${ACCENTS_FROM}.0);
vec3 figureTone = vTone;
float fine = 1.0 - smoothstep(0.0012, 0.0035, length(fwidth(vCloth)));
if ${isFabric("stripes")} figureTone = mix(figureTone, vAccent, band(vCloth.y / 0.052, 0.36));
if ${isFabric("check")} {
  float across = band(vCloth.x / 0.062, 0.42);
  float down = band(vCloth.y / 0.062, 0.42);
  figureTone = mix(figureTone, vAccent, (across + down) * 0.36);
  figureTone = mix(figureTone, vec3(0.93, 0.89, 0.8), max(band(vCloth.x / 0.062 + 0.5, 0.07), band(vCloth.y / 0.062 + 0.5, 0.07)) * 0.4);
}
if ${isFabric("dots")} {
  vec2 cell = vCloth / 0.043;
  cell.x += step(1.0, mod(cell.y, 2.0)) * 0.5;
  float ring = length(fract(cell) - 0.5);
  float edge = fwidth(ring);
  figureTone = mix(figureTone, vAccent, mix(smoothstep(0.2 + edge, 0.2 - edge, ring), 0.12, smoothstep(0.3, 0.7, edge)));
}
if ${isFabric("knit")} {
  vec2 stitch = vCloth / vec2(0.0125, 0.011);
  float lean = abs(fract(stitch.x) - 0.5);
  float loops = sin((stitch.y + lean * 1.1) * 6.2832) * 0.5 + 0.5;
  figureTone *= mix(1.0, 0.86 + 0.16 * loops - 0.12 * smoothstep(0.1, 0.0, lean), fine);
}
if ${isFabric("denim")} {
  figureTone *= 1.0 - 0.1 * fine * step(0.5, fract((vCloth.x + vCloth.y) / 0.0042));
  figureTone = mix(figureTone, vec3(0.72, 0.79, 0.87), 0.055 * smoothstep(0.16, 0.0, abs(vCloth.y - 0.3)));
}
if ${isFabric("hair")} {
  float strand = sin(vCloth.x * 900.0) * 0.5 + sin(vCloth.x * 2300.0 + 1.7) * 0.5;
  figureTone *= 1.0 + 0.1 * strand * fine;
}
if ${isFabric("fur")} {
  vec2 lock = vCloth / vec2(0.0036, 0.024);
  float strand = floor(lock.x);
  float lie = fract(lock.y + fract(sin(strand * 12.9898) * 437.5453));
  figureTone *= mix(1.0, 0.95 + 0.09 * lie * smoothstep(1.0, 0.7, lie), fine);
}
if (!${isFabric("skin")}) figureTone *= mix(0.42, 1.0, vDry);
diffuseColor.rgb = figureTone;
`;

const NIGHT_LIGHT = `
const vec3 LUMA = vec3(0.3, 0.59, 0.11);
float paleness = dot(figureTone, LUMA);
float reached = dot(reflectedLight.directDiffuse + reflectedLight.indirectDiffuse, LUMA) / paleness;
if ${isFabric("skin")} {
  vec3 moonlit = mix(figureTone, vec3(0.72, 1.02, 1.12) * paleness, 0.55);
  totalEmissiveRadiance += moonlit * uNight * 0.08 / (0.08 + paleness) * exp(-reached);
} else {
  float skyward = 0.5 + 0.5 * dot(normal, normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz));
  float rim = pow(1.0 - max(0.0, dot(normal, normalize(vViewPosition))), 3.0);
  float darkness = 1.0 - smoothstep(0.02, 0.2, paleness);
  totalEmissiveRadiance += vec3(0.5, 0.7, 1.0) * uNight * darkness * (0.05 * skyward * skyward + 0.16 * rim) * exp(-reached);
}
`;

export function createFigureMaterials(bones: { value: THREE.DataTexture }, night: { readonly value: number }) {
  const cloth = new THREE.MeshStandardMaterial({ roughness: 0.78, metalness: 0, shadowSide: THREE.DoubleSide });
  cloth.customProgramCacheKey = () => "figure";
  cloth.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { uBones: bones, uNight: night });
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", `#include <common>\nattribute vec4 tone;\nattribute vec2 cloth;\nvarying vec3 vTone;\nvarying vec2 vCloth;\nflat varying float vCode;\nflat varying vec3 vAccent;\nflat varying float vDry;`)
      .replace("#include <batching_pars_vertex>", `#include <batching_pars_vertex>\n${SKINNING_HEAD}`)
      .replace("#include <beginnormal_vertex>", `${SKINNING}\nvec3 objectNormal = normalize(mat3(bend) * normal);`)
      .replace(
        "#include <begin_vertex>",
        `${POSITION}
vTone = pow(tone.rgb, vec3(2.2));
vCode = floor(tone.a * 255.0 + 0.5);
vCloth = cloth * ${FIGURE_UNIT}.0;
vec4 accent = texelFetch(uBones, ivec2(${ACCENT_START} + int(vCode / ${ACCENTS_FROM}.0), person), 0);
vAccent = pow(accent.rgb, vec3(2.2));
vDry = accent.a;`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>\n${FRAGMENT_HEAD}`)
      .replace("#include <color_fragment>", FRAGMENT_COLOR)
      .replace("#include <roughnessmap_fragment>", `float roughnessFactor = (${isFabric("gloss")} ? 0.24 : ${isFabric("hair")} ? 0.56 : ${isFabric("fur")} ? 0.95 : roughness) * mix(0.4, 1.0, vDry);`)
      .replace("#include <aomap_fragment>", `#include <aomap_fragment>\n${NIGHT_LIGHT}`)
      .replace("#include <emissivemap_fragment>", `if ${isFabric("glow")} totalEmissiveRadiance += figureTone * 0.65;`);
  };
  const shadow = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide });
  shadow.customProgramCacheKey = () => "figure-shadow";
  shadow.onBeforeCompile = (shader) => {
    shader.uniforms.uBones = bones;
    shader.vertexShader = shader.vertexShader
      .replace("#include <batching_pars_vertex>", `#include <batching_pars_vertex>\n${SKINNING_HEAD}`)
      .replace("#include <begin_vertex>", `${SKINNING}\n${POSITION}`);
  };
  return { cloth, shadow };
}
