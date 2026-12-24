import * as THREE from "three";
import type { RaisedBlock } from "./architecture.ts";
import { BOARDS } from "./cityPlan.ts";
import { cutawayUniforms } from "./cutaway.ts";
import { houseLights } from "./houseLights.ts";
import { FACADE_COLOR, FACADE_HEAD } from "./facadeShader.ts";
import { shopGlass } from "./glass.ts";
import { onReplaced } from "../versionLife.ts";
import { kitUniforms } from "./kitBatch.ts";
import { MASONRY_UNIT, UNPACK_PLAN } from "./masonry.ts";
import { CLOSE_REACH, MIDWAY_REACH, type PackedMasonry, type PackedOutline, UNPACK_WALL } from "./quadStore.ts";
import { windUniforms } from "./wind.ts";

const SIGN_HEIGHT = 64;
const SIGN_WIDTH = 512;
const DIGIT_WIDTH = SIGN_WIDTH / 10;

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
`;

const VERTEX_BODY = `
#include <begin_vertex>
vec3 shown = style.rgb / 255.0;
vWall = wall ${UNPACK_WALL};
vStyle = vec4(mix(pow((shown + 0.055) / 1.055, vec3(2.4)), shown / 12.92, step(shown, vec3(0.04045))), style.w);
vPlan = plan ${UNPACK_PLAN};
vSpot = (modelMatrix * vec4(position, 1.0)).xyz;
vFace = normal;
`;

export const facadeMaterial = new THREE.MeshStandardMaterial({ roughness: 0.84, metalness: 0, side: THREE.DoubleSide });
const signs = { value: null as THREE.Texture | null };
onReplaced(() => (signs.value = null));
facadeMaterial.customProgramCacheKey = () => "world-facade";
facadeMaterial.onBeforeCompile = (shader) => {
  Object.assign(shader.uniforms, kitUniforms, cutawayUniforms, houseLights, windUniforms, { uSigns: signs });
  shader.vertexShader = shader.vertexShader
    .replace("#include <common>", `#include <common>\n${VERTEX_HEAD}`)
    .replace("#include <begin_vertex>", VERTEX_BODY);
  shader.fragmentShader = shader.fragmentShader
    .replace("#include <common>", `#include <common>\n${FACADE_HEAD}`)
    .replace("#include <color_fragment>", FACADE_COLOR)
    .replace("#include <emissivemap_fragment>", "totalEmissiveRadiance += glow;\nstyleLit += warmth;")
    .replace("#include <fog_fragment>", "#include <fog_fragment>\ngl_FragColor.rgb += beam * smoothstep(fogNear, fogFar, vFogDepth);");
};
const casterMaterial = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, side: THREE.DoubleSide });


const eye = new THREE.Vector3();

function wrap({ position, normal, index, center, radius }: PackedOutline): THREE.BufferGeometry {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(position, 4));
  geometry.setAttribute("normal", new THREE.BufferAttribute(normal, 4, true));
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(...center), radius);
  return geometry.setIndex(new THREE.BufferAttribute(index, 1));
}

function wrapFacades({ wall, style, plan, index, shown, ...outline }: PackedMasonry): THREE.Mesh {
  const geometry = wrap({ ...outline, index });
  geometry.setAttribute("wall", new THREE.BufferAttribute(wall, 4));
  geometry.setAttribute("style", new THREE.BufferAttribute(style, 4));
  geometry.setAttribute("plan", new THREE.BufferAttribute(plan, 4));
  const mesh = new THREE.Mesh(geometry, facadeMaterial);
  mesh.receiveShadow = true;
  const { center, radius } = geometry.boundingSphere!;
  mesh.onBeforeRender = (_renderer, _scene, camera) => {
    const gap = mesh.localToWorld(eye.copy(center)).distanceTo(camera.position) - radius * MASONRY_UNIT;
    geometry.setDrawRange(0, shown[gap < CLOSE_REACH ? 0 : gap < MIDWAY_REACH ? 1 : 2]);
  };
  return mesh;
}

function wrapBlock({ x, z, stone, glass, shade }: RaisedBlock): THREE.Mesh[] {
  const caster = new THREE.Mesh(wrap(shade), casterMaterial);
  caster.castShadow = true;
  const parts = [wrapFacades(stone), caster, new THREE.Mesh(wrap(glass), shopGlass)].filter(({ geometry }) => geometry.index!.count > 0);
  for (const part of parts) {
    part.position.set(x, 0, z);
    part.scale.setScalar(MASONRY_UNIT);
    part.userData.sharedMaterial = true;
  }
  return parts;
}

export function wrapTown(blocks: readonly RaisedBlock[]): THREE.Group {
  signs.value ??= paintSigns();
  const root = new THREE.Group();
  root.add(...blocks.flatMap(wrapBlock));
  return root;
}
