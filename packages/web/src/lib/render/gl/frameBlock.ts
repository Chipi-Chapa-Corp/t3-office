import * as THREE from "three";
import type { GlState } from "./glState.ts";

export interface SceneLights {
  readonly directional: readonly THREE.DirectionalLight[];
  readonly point: readonly THREE.PointLight[];
  readonly hemisphere: readonly THREE.HemisphereLight[];
  readonly shadowed: readonly THREE.DirectionalLight[];
  readonly ambient: readonly THREE.AmbientLight[];
}

export interface FrameSurroundings {
  readonly lights: SceneLights;
  readonly fog: THREE.Fog | null;
  readonly environmentIntensity: number;
  readonly environmentRotation: THREE.Euler;
  readonly exposure: number;
}

export interface LightCounts {
  readonly directional: number;
  readonly point: number;
  readonly hemisphere: number;
  readonly shadowed: number;
}

export function countLights({ directional, point, hemisphere, shadowed }: SceneLights): LightCounts {
  return {
    directional: directional.length,
    point: point.length,
    hemisphere: hemisphere.length,
    shadowed: shadowed.length,
  };
}

const STRUCTS = `
struct DirectionalLight { vec3 direction; vec3 color; };
struct DirectionalLightShadow { float shadowIntensity; float shadowBias; float shadowNormalBias; float shadowRadius; vec2 shadowMapSize; };
struct HemisphereLight { vec3 direction; vec3 skyColor; vec3 groundColor; };
struct PointLight { vec3 position; vec3 color; float distance; float decay; };`;

const FIXED_FLOATS = 60;
const FLOATS = { shadowMatrix: 16, directional: 8, shadow: 8, hemisphere: 12, point: 12 } as const;

export function describeFrameBlock({ directional, point, hemisphere, shadowed }: LightCounts): string {
  const array = (type: string, name: string, count: number) => (count > 0 ? `  ${type} ${name}[ ${count} ];\n` : "");
  return `${STRUCTS}
layout(std140) uniform SceneFrame {
  mat4 projectionMatrix;
  mat4 viewMatrix;
  vec3 cameraPosition;
  float toneMappingExposure;
  vec3 fogColor;
  float fogNear;
  vec3 ambientLightColor;
  float fogFar;
  mat3 envMapRotation;
  float envMapIntensity;
  bool isOrthographic;
  float litPointLights;
${array("mat4", "directionalShadowMatrix", shadowed)}${array("DirectionalLight", "directionalLights", directional)}${array("DirectionalLightShadow", "directionalLightShadows", shadowed)}${array("HemisphereLight", "hemisphereLights", hemisphere)}${array("PointLight", "pointLights", point)}};
`;
}

const BLOCK_UNIFORM =
  /uniform\s+\w+\s+(?:projectionMatrix|viewMatrix|cameraPosition|toneMappingExposure|fogColor|fogNear|fogFar|ambientLightColor|envMapRotation|envMapIntensity|isOrthographic|directionalShadowMatrix|directionalLights|directionalLightShadows|hemisphereLights|pointLights)\s*(?:\[[^\]]*\])?\s*;/g;
const BLOCK_STRUCT = /struct\s+(?:DirectionalLight|DirectionalLightShadow|HemisphereLight|PointLight)\s*\{[^}]*\}\s*;/g;

export function dropBlockUniforms(source: string): string {
  return source.replace(BLOCK_UNIFORM, "").replace(BLOCK_STRUCT, "");
}

const direction = new THREE.Vector3();
const targetPosition = new THREE.Vector3();
const environmentTurn = new THREE.Matrix4();

export class FrameBlock {
  readonly buffer: WebGLBuffer;
  readonly #state: GlState;
  #data = new Float32Array(FIXED_FLOATS);
  #sent = new Float32Array(0);

  constructor(state: GlState) {
    this.#state = state;
    this.buffer = state.gl.createBuffer();
  }

  write(camera: THREE.Camera, surroundings: FrameSurroundings): void {
    const { lights, fog, exposure, environmentIntensity, environmentRotation } = surroundings;
    const length =
      FIXED_FLOATS +
      lights.shadowed.length * (FLOATS.shadowMatrix + FLOATS.shadow) +
      lights.directional.length * FLOATS.directional +
      lights.hemisphere.length * FLOATS.hemisphere +
      lights.point.length * FLOATS.point;
    if (this.#data.length !== length) this.#data = new Float32Array(length);
    const data = this.#data;
    const view = camera.matrixWorldInverse;
    data.set(camera.projectionMatrix.elements, 0);
    data.set(view.elements, 16);
    const eye = camera.matrixWorld.elements;
    data[32] = eye[12]!;
    data[33] = eye[13]!;
    data[34] = eye[14]!;
    data[35] = exposure;
    if (fog) {
      fog.color.toArray(data, 36);
      data[39] = fog.near;
      data[43] = fog.far;
    }
    data[40] = data[41] = data[42] = 0;
    for (const { color, intensity } of lights.ambient) {
      data[40]! += color.r * intensity;
      data[41]! += color.g * intensity;
      data[42]! += color.b * intensity;
    }
    const turn = environmentTurn.makeRotationFromEuler(environmentRotation).elements;
    for (let column = 0; column < 3; column += 1) {
      for (let row = 0; row < 3; row += 1) data[44 + column * 4 + row] = turn[row * 4 + column]!;
    }
    data[56] = environmentIntensity;
    data[57] = "isOrthographicCamera" in camera ? 1 : 0;
    let at = FIXED_FLOATS;
    for (const { shadow } of lights.shadowed) {
      data.set(shadow.matrix.elements, at);
      at += FLOATS.shadowMatrix;
    }
    for (const light of lights.directional) {
      direction.setFromMatrixPosition(light.matrixWorld);
      direction.sub(targetPosition.setFromMatrixPosition(light.target.matrixWorld)).transformDirection(view);
      direction.toArray(data, at);
      at = this.#writeColor(light.color, light.intensity, at + 4) + 4;
    }
    for (const { shadow } of lights.shadowed) {
      data[at] = shadow.intensity;
      data[at + 1] = shadow.bias;
      data[at + 2] = shadow.normalBias;
      data[at + 3] = shadow.radius;
      data[at + 4] = shadow.mapSize.x;
      data[at + 5] = shadow.mapSize.y;
      at += FLOATS.shadow;
    }
    for (const light of lights.hemisphere) {
      direction.setFromMatrixPosition(light.matrixWorld).transformDirection(view).toArray(data, at);
      this.#writeColor(light.color, light.intensity, at + 4);
      this.#writeColor(light.groundColor, light.intensity, at + 8);
      at += FLOATS.hemisphere;
    }
    data[58] = 0;
    for (const light of lights.point) {
      if (light.intensity === 0 || light.color.getHex() === 0) continue;
      data[58] += 1;
      direction.setFromMatrixPosition(light.matrixWorld).applyMatrix4(view).toArray(data, at);
      this.#writeColor(light.color, light.intensity, at + 4);
      data[at + 7] = light.distance;
      data[at + 8] = light.decay;
      at += FLOATS.point;
    }
    this.#send();
  }

  dispose(): void {
    this.#state.gl.deleteBuffer(this.buffer);
  }

  #writeColor(color: THREE.Color, intensity: number, at: number): number {
    const data = this.#data;
    data[at] = color.r * intensity;
    data[at + 1] = color.g * intensity;
    data[at + 2] = color.b * intensity;
    return at;
  }

  #send(): void {
    const { gl } = this.#state;
    const data = this.#data;
    const sent = this.#sent;
    this.#state.bindFrameBlock(this.buffer);
    if (sent.length !== data.length) {
      this.#sent = data.slice();
      gl.bufferData(gl.UNIFORM_BUFFER, data, gl.DYNAMIC_DRAW);
      return;
    }
    let first = 0;
    while (first < data.length && data[first] === sent[first]) first += 1;
    if (first === data.length) return;
    let last = data.length - 1;
    while (data[last] === sent[last]) last -= 1;
    sent.set(data);
    gl.bufferSubData(gl.UNIFORM_BUFFER, first * 4, data, first, last - first + 1);
  }
}
