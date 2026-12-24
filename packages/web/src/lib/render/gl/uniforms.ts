import * as THREE from "three";
import type { GlState, WebGL } from "./glState.ts";

export type UniformValue =
  | number
  | boolean
  | THREE.Vector2
  | THREE.Vector3
  | THREE.Vector4
  | THREE.Color
  | THREE.Matrix3
  | THREE.Matrix4
  | ArrayLike<number>
  | readonly { toArray(target: number[], offset: number): unknown }[];

export class UniformSlot {
  readonly #upload: (values: Float32Array) => void;
  readonly #sent: Float32Array;
  readonly #scratch: number[];
  #isFresh = true;

  constructor(gl: WebGL, location: WebGLUniformLocation, type: number, size: number) {
    const { components, upload } = describeType(gl, location, type);
    this.#sent = new Float32Array(components * size);
    this.#scratch = new Array<number>(components * size).fill(0);
    this.#upload = upload;
  }

  set(value: UniformValue): void {
    if (typeof value === "number") this.setOne(value);
    else if (typeof value === "boolean") this.setOne(value ? 1 : 0);
    else if (value instanceof THREE.Color) this.setThree(value.r, value.g, value.b);
    else if ("elements" in value) this.setMany(value.elements);
    else if (value instanceof THREE.Vector3) this.setThree(value.x, value.y, value.z);
    else if ("toArray" in value) this.setMany(value.toArray(this.#scratch, 0));
    else if (value.length > 0 && typeof value[0] !== "number") {
      const items = value as readonly { toArray(target: number[], offset: number): unknown }[];
      const stride = this.#sent.length / items.length;
      items.forEach((item, index) => item.toArray(this.#scratch, index * stride));
      this.setMany(this.#scratch);
    } else this.setMany(value as ArrayLike<number>);
  }

  setOne(value: number): void {
    const sent = this.#sent;
    if (sent[0] === Math.fround(value) && !this.#isFresh) return;
    sent[0] = value;
    this.#send();
  }

  setThree(x: number, y: number, z: number): void {
    const sent = this.#sent;
    if (sent[0] === Math.fround(x) && sent[1] === Math.fround(y) && sent[2] === Math.fround(z) && !this.#isFresh) return;
    sent[0] = x;
    sent[1] = y;
    sent[2] = z;
    this.#send();
  }

  setMany(values: ArrayLike<number>): boolean {
    const sent = this.#sent;
    const length = Math.min(sent.length, values.length);
    let at = 0;
    if (!this.#isFresh) while (at < length && sent[at] === Math.fround(values[at]!)) at += 1;
    if (at === length) return false;
    for (; at < length; at += 1) sent[at] = values[at]!;
    this.#send();
    return true;
  }

  #send(): void {
    this.#isFresh = false;
    this.#upload(this.#sent);
  }
}

function describeType(gl: WebGL, location: WebGLUniformLocation, type: number): { components: number; upload(values: Float32Array): void } {
  switch (type) {
    case gl.FLOAT:
      return { components: 1, upload: (values) => gl.uniform1fv(location, values) };
    case gl.FLOAT_VEC2:
      return { components: 2, upload: (values) => gl.uniform2fv(location, values) };
    case gl.FLOAT_VEC3:
      return { components: 3, upload: (values) => gl.uniform3fv(location, values) };
    case gl.FLOAT_VEC4:
      return { components: 4, upload: (values) => gl.uniform4fv(location, values) };
    case gl.FLOAT_MAT3:
      return { components: 9, upload: (values) => gl.uniformMatrix3fv(location, false, values) };
    case gl.FLOAT_MAT4:
      return { components: 16, upload: (values) => gl.uniformMatrix4fv(location, false, values) };
    case gl.INT:
    case gl.BOOL:
      return { components: 1, upload: (values) => gl.uniform1iv(location, Int32Array.from(values)) };
    case gl.UNSIGNED_INT:
      return { components: 1, upload: (values) => gl.uniform1uiv(location, Uint32Array.from(values)) };
    case gl.INT_VEC2:
      return { components: 2, upload: (values) => gl.uniform2iv(location, Int32Array.from(values)) };
    default:
      throw new Error(`Unsupported uniform type ${type}`);
  }
}

export interface SamplerSlot {
  readonly name: string;
  readonly unit: number;
  readonly size: number;
  readonly target: number;
}

export interface ProgramUniforms {
  readonly values: ReadonlyMap<string, UniformSlot>;
  readonly samplers: readonly SamplerSlot[];
}

export const SHADOW_UNIT = 0;
export const ENVIRONMENT_UNIT = 1;
export const REFLECTANCE_UNIT = 2;
const FIRST_FREE_UNIT = 3;
const RESERVED_UNITS: Readonly<Record<string, number>> = {
  directionalShadowMap: SHADOW_UNIT,
  envMap: ENVIRONMENT_UNIT,
  dfgLUT: REFLECTANCE_UNIT,
};

function samplerTarget(gl: WebGL, type: number): number | null {
  switch (type) {
    case gl.SAMPLER_2D:
    case gl.SAMPLER_2D_SHADOW:
    case gl.INT_SAMPLER_2D:
    case gl.UNSIGNED_INT_SAMPLER_2D:
      return gl.TEXTURE_2D;
    case gl.SAMPLER_CUBE:
      return gl.TEXTURE_CUBE_MAP;
    case gl.SAMPLER_2D_ARRAY:
      return gl.TEXTURE_2D_ARRAY;
    case gl.SAMPLER_3D:
      return gl.TEXTURE_3D;
    default:
      return null;
  }
}

export function collectUniforms(state: GlState, program: WebGLProgram, isLit: boolean): ProgramUniforms {
  const { gl } = state;
  const values = new Map<string, UniformSlot>();
  const samplers: SamplerSlot[] = [];
  let nextUnit = isLit ? FIRST_FREE_UNIT : 0;
  state.useProgram(program);
  const count = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS) as number;
  for (let index = 0; index < count; index += 1) {
    const info = gl.getActiveUniform(program, index)!;
    const location = gl.getUniformLocation(program, info.name);
    if (location === null) continue;
    const name = info.name.replace(/\[0\]$/, "");
    const target = samplerTarget(gl, info.type);
    if (target === null) {
      values.set(name, new UniformSlot(gl, location, info.type, info.size));
      continue;
    }
    const reserved = isLit ? RESERVED_UNITS[name] : undefined;
    const unit = reserved ?? nextUnit;
    if (reserved === undefined) nextUnit += info.size;
    gl.uniform1iv(location, Int32Array.from({ length: info.size }, (_, offset) => unit + offset));
    samplers.push({ name, unit, size: info.size, target });
  }
  return { values, samplers };
}
