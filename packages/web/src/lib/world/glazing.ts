import * as THREE from "three";
import { CUTAWAY_GLSL, cutawayUniforms } from "./cutaway.ts";
import { footfallUniforms } from "./footfall.ts";
import { kitUniforms, VERTEX_HEAD, VERTEX_PROJECT } from "./kitBatch.ts";
import { MATTE_CODE } from "./kitFormat.ts";
import { SOFT_NOISE_GLSL } from "./noiseShader.ts";
import { GLOW_CODE, LACQUER_CODE } from "./sculptor.ts";
import { COAT_GLSL } from "./vehicles/coat.ts";
import { windUniforms } from "./wind.ts";

const SHADE_LENGTH = 1.1;

const CAST_SHADE = VERTEX_PROJECT.replace(
  "kitSpot = spot;",
  `if (vCode == ${MATTE_CODE}.0) {
  vec2 away = -uSunward.xz / max(0.45, uSunward.y);
  vec2 outward = normalize(spot.xz - foot.xz + 0.0001);
  spot.xz += away * ${SHADE_LENGTH} * (1.0 - uNight) * smoothstep(-0.25, 0.35, dot(outward, normalize(away + 0.0001)));
}
kitSpot = spot;`,
);

const FRAGMENT_HEAD = `
varying vec3 vTone;
varying vec3 vSpot;
flat varying float vCode;
flat varying vec3 vFoot;
flat varying float vState;
varying vec2 vLeaf;
uniform float uNight;
uniform vec3 uSkyTone;
${CUTAWAY_GLSL}
${SOFT_NOISE_GLSL}
${COAT_GLSL}
`;

const FRAGMENT_COLOR = `
if (vCode == ${GLOW_CODE}.0) {
  diffuseColor = vec4(vTone * 1.5 * smoothstep(0.2, 0.6, uNight) * mod(vState, 2.0), 0.0);
} else if (vCode == ${MATTE_CODE}.0) {
  diffuseColor = vec4(vec3(0.02, 0.03, 0.07), 1.0) * vTone.r * mix(0.66, 0.45, uNight);
} else {
  float whole = wholeness(vState);
  if (whole < 0.5 && isCutAway(vec3(vSpot.x, max(vSpot.y, vFoot.y), vSpot.z), 0.15, stopAt(vSpot), 1.0)) discard;
  vec3 toEye = normalize(cameraPosition - vSpot);
  vec3 facing = normalize(cross(dFdx(vSpot), dFdy(vSpot)));
  float grazing = pow(1.0 - abs(dot(toEye, facing)), 3.0);
  float mirrored = smoothstep(-0.05, 0.5, reflect(-toEye, facing).y);
  float sweep = fract((vSpot.x + vSpot.z + vSpot.y * 1.3 + (cameraPosition.x + cameraPosition.z) * 0.1) * 0.42);
  float streak = smoothstep(0.0, 0.03, sweep) * smoothstep(0.24, 0.21, sweep) + 0.6 * smoothstep(0.3, 0.33, sweep) * smoothstep(0.4, 0.37, sweep);
  float daylight = 1.0 - uNight * 0.8;
  float cover = 0.1 + grazing * 0.5 * mirrored + streak * 0.16 * daylight;
  vec3 cabinLight = vec3(1.0, 0.72, 0.38) * 0.34 * smoothstep(0.2, 0.6, uNight) * step(${LACQUER_CODE}.0, vCode);
  vec4 pane = vec4(mix(uSkyTone, vec3(1.0), 0.35 + streak * 0.4) * daylight * cover + cabinLight, cover);
  float dust = mudOn(filthOf(vState), vLeaf, vSpot.y - vFoot.y) * 0.8;
  float lather = latherOn(vState, vLeaf) * 0.94;
  pane = mix(mix(pane, vec4(mudTone(vLeaf) * daylight, 1.0), dust), vec4(latherTone(vLeaf) * daylight, 1.0), lather);
  diffuseColor = pane * (1.0 - shareGone(whole));
}
`;

export function createGlazingMaterial(): THREE.MeshBasicMaterial {
  const material = new THREE.MeshBasicMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    fog: false,
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
    blendSrcAlpha: THREE.ZeroFactor,
    blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
  });
  material.customProgramCacheKey = () => "world-glazing";
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, kitUniforms, cutawayUniforms, windUniforms, footfallUniforms);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", `#include <common>\n${VERTEX_HEAD}\nuniform vec3 uSunward;\nuniform float uNight;`)
      .replace("#include <project_vertex>", CAST_SHADE);
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>\n${FRAGMENT_HEAD}`)
      .replace("#include <color_fragment>", FRAGMENT_COLOR);
  };
  return material;
}
