import type * as THREE from "three";
import { reportFault } from "../../faults.ts";
import type { GlState } from "./glState.ts";
import type { AssembledShader } from "./shaderSource.ts";
import { collectUniforms, type ProgramUniforms } from "./uniforms.ts";

const FIXED_ATTRIBUTES = [
  "position",
  "normal",
  "uv",
  "color",
  "tangent",
  "instanceMatrix",
  "instanceMatrix1",
  "instanceMatrix2",
  "instanceMatrix3",
  "instanceColor",
] as const;
export const INSTANCE_MATRIX_LOCATION = FIXED_ATTRIBUTES.indexOf("instanceMatrix");
const DECLARED_ATTRIBUTE = /^\s*(?:layout\s*\([^)]*\)\s*)?(?:attribute|in)\s+(?:(?:highp|mediump|lowp)\s+)?\w+\s+(\w+)\s*;/gm;

export type AttributeLayout = readonly { readonly name: string; readonly location: number }[];

interface ParallelCompile {
  readonly COMPLETION_STATUS_KHR: number;
}

const NO_UNIFORMS: ProgramUniforms = { values: new Map(), samplers: [] };

export class SceneProgram {
  readonly handle: WebGLProgram;
  readonly attributes: AttributeLayout;
  readonly layoutKey: string;
  readonly #state: GlState;
  readonly #name: string;
  readonly #vertexShader: WebGLShader;
  readonly #fragmentShader: WebGLShader;
  readonly #plainFragmentShader: string;
  readonly #isLit: boolean;
  readonly #completion: ParallelCompile | null;
  #uniforms: ProgramUniforms | null = null;
  #isReady = false;
  #look: "full" | "plain" | "none" = "full";

  constructor(state: GlState, name: string, source: AssembledShader, isLit: boolean) {
    const { gl } = state;
    this.#state = state;
    this.#name = name;
    this.#isLit = isLit;
    this.#completion = gl.getExtension("KHR_parallel_shader_compile") as ParallelCompile | null;
    this.handle = gl.createProgram();
    this.#vertexShader = this.#compile(gl.VERTEX_SHADER, source.vertexShader);
    this.#fragmentShader = this.#compile(gl.FRAGMENT_SHADER, source.fragmentShader);
    this.#plainFragmentShader = source.plainFragmentShader;
    const declared = [...source.vertexShader.matchAll(DECLARED_ATTRIBUTE)].map(([, name]) => name!);
    const custom = [...new Set(declared)].filter((name) => !(FIXED_ATTRIBUTES as readonly string[]).includes(name));
    const fixed = FIXED_ATTRIBUTES.map((name, location) => ({ name, location })).filter(({ name }) => declared.includes(name));
    const unused = Array.from({ length: gl.getParameter(gl.MAX_VERTEX_ATTRIBS) as number }, (_, location) => location).filter(
      (location) => location >= FIXED_ATTRIBUTES.length,
    );
    this.attributes = [...fixed, ...custom.map((name, index) => ({ name, location: unused[index]! }))];
    this.layoutKey = custom.join(",");
    for (const { name, location } of this.attributes) gl.bindAttribLocation(this.handle, location, name);
    gl.linkProgram(this.handle);
  }

  isReady(): boolean {
    if (this.#isReady || this.#completion === null) return true;
    const { gl } = this.#state;
    this.#isReady = gl.getProgramParameter(this.handle, this.#completion.COMPLETION_STATUS_KHR) as boolean;
    return this.#isReady;
  }

  link(): ProgramUniforms {
    this.#uniforms ??= this.#collect();
    return this.#uniforms;
  }

  canDraw(material: THREE.Material): boolean {
    return this.#look === "full" || (this.#look === "plain" && !material.transparent);
  }

  dispose(): void {
    this.#state.gl.deleteProgram(this.handle);
  }

  #compile(type: number, source: string): WebGLShader {
    const { gl } = this.#state;
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(this.handle, shader);
    return shader;
  }

  #collect(): ProgramUniforms {
    const { gl } = this.#state;
    if (this.#hasFailed()) this.#becomePlain();
    gl.deleteShader(this.#vertexShader);
    gl.deleteShader(this.#fragmentShader);
    if (this.#look === "none") return NO_UNIFORMS;
    const block = gl.getUniformBlockIndex(this.handle, "SceneFrame");
    if (block !== gl.INVALID_INDEX) gl.uniformBlockBinding(this.handle, block, 0);
    return collectUniforms(this.#state, this.handle, this.#isLit);
  }

  #hasFailed(): boolean {
    const { gl } = this.#state;
    return !gl.getProgramParameter(this.handle, gl.LINK_STATUS) && !gl.isContextLost();
  }

  #becomePlain(): void {
    const { gl } = this.#state;
    const logs = [gl.getProgramInfoLog(this.handle), gl.getShaderInfoLog(this.#vertexShader), gl.getShaderInfoLog(this.#fragmentShader)];
    reportFault(`shader ${this.#name}`, logs.filter(Boolean).join("\n"));
    gl.detachShader(this.handle, this.#fragmentShader);
    gl.deleteShader(this.#compile(gl.FRAGMENT_SHADER, this.#plainFragmentShader));
    gl.linkProgram(this.handle);
    this.#look = this.#hasFailed() ? "none" : "plain";
  }
}
