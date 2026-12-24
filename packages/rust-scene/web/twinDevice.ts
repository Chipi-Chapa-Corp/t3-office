import type { Reader } from "./reader.ts";

export type Value = Float32Array | Int32Array;

const UPLOAD_UNIT = 31;
const TEXTURE_FIELDS = [0x2801, 0x2800, 0x2802, 0x2803, 0x8072, 0x884c, 0x884d];
const ANISOTROPY = 0x84fe;
const CAPABILITIES = [0x0be2, 0x0b44, 0x0b71, 0x8037, 0x0c11, 0x809e, 0x0b90];
const COMPLETION_STATUS = 0x91b1;

export interface Program {
  readonly object: WebGLProgram;
  readonly names: readonly string[];
  readonly kinds: Uint32Array;
  readonly held: Int32Array;
  locations: readonly (WebGLUniformLocation | null)[];
  frameVersion: number;
}

export interface Texture {
  readonly object: WebGLTexture;
  readonly target: number;
  readonly format: number;
  readonly kind: number;
  readonly width: number;
  readonly data: ArrayBufferView;
}

interface MultiDraw {
  multiDrawElementsWEBGL(
    mode: number, counts: Int32Array, countsAt: number, type: number, starts: Int32Array, startsAt: number, count: number,
  ): void;
}

function viewOf(kind: number, bytes: Uint8Array): ArrayBufferView {
  if (kind === 0x1406) return new Float32Array(bytes.buffer, bytes.byteOffset, bytes.length / 4);
  if (kind === 0x1405) return new Uint32Array(bytes.buffer, bytes.byteOffset, bytes.length / 4);
  return bytes;
}

export class Device {
  readonly gl: WebGL2RenderingContext;
  readonly programs: readonly Program[];
  readonly textures: readonly Texture[];
  readonly #multiDraw: MultiDraw;
  readonly #vertexArrays: readonly WebGLVertexArrayObject[];
  readonly #framebuffers: readonly WebGLFramebuffer[];
  readonly #boundTextures = new Int32Array(32).fill(-1);
  readonly #state = new Float32Array(20).fill(Number.NaN);
  #boundProgram = -1;
  #boundVertexArray = -1;
  #activeUnit = UPLOAD_UNIT;
  #stateId = -1;

  constructor(gl: WebGL2RenderingContext, reader: Reader) {
    this.gl = gl;
    for (const name of [
      "EXT_color_buffer_float", "OES_texture_float_linear", "EXT_texture_filter_anisotropic", "KHR_parallel_shader_compile",
    ]) {
      gl.getExtension(name);
    }
    this.#multiDraw = gl.getExtension("WEBGL_multi_draw") as unknown as MultiDraw;
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    this.programs = reader.list(() => {
      const object = gl.createProgram();
      for (const kind of [gl.VERTEX_SHADER, gl.FRAGMENT_SHADER]) {
        const shader = gl.createShader(kind)!;
        gl.shaderSource(shader, reader.text());
        gl.compileShader(shader);
        gl.attachShader(object, shader);
      }
      const uniforms = reader.list(() => ({ name: reader.text(), kind: reader.u32(), size: reader.u32() }));
      for (const [name, location] of reader.list(() => [reader.text(), reader.u32()] as const)) {
        gl.bindAttribLocation(object, location, name);
      }
      gl.linkProgram(object);
      return {
        object,
        names: uniforms.map(({ name }) => name),
        kinds: Uint32Array.from(uniforms, ({ kind }) => kind),
        held: new Int32Array(uniforms.length).fill(-1),
        locations: [],
        frameVersion: 0,
      };
    });
    const buffers = reader.list(() => {
      const target = reader.u32();
      const buffer = gl.createBuffer();
      gl.bindBuffer(target, buffer);
      gl.bufferData(target, reader.bytes(), gl.STATIC_DRAW);
      return buffer;
    });
    this.#vertexArrays = reader.list(() => {
      const vertexArray = gl.createVertexArray();
      gl.bindVertexArray(vertexArray);
      const index = reader.i32();
      for (let left = reader.u32(); left > 0; left -= 1) {
        const [location, buffer, size, kind, normalized, integer, stride, offset, divisor] =
          reader.ints(9) as unknown as [number, number, number, number, number, number, number, number, number];
        gl.bindBuffer(gl.ARRAY_BUFFER, buffers[buffer]!);
        gl.enableVertexAttribArray(location);
        if (integer === 1) gl.vertexAttribIPointer(location, size, kind, stride, offset);
        else gl.vertexAttribPointer(location, size, kind, normalized === 1, stride, offset);
        gl.vertexAttribDivisor(location, divisor);
      }
      if (index >= 0) gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, buffers[index]!);
      return vertexArray;
    });
    gl.bindVertexArray(null);
    gl.activeTexture(gl.TEXTURE0 + UPLOAD_UNIT);
    this.textures = reader.list(() => {
      const [target, levels, internal, format, kind, width, height, depth, hasData] =
        reader.ints(9) as unknown as [number, number, number, number, number, number, number, number, number];
      const object = gl.createTexture();
      gl.bindTexture(target, object);
      if (depth > 0) gl.texStorage3D(target, levels, internal, width, height, depth);
      else gl.texStorage2D(target, levels, internal, width, height);
      for (const field of TEXTURE_FIELDS) gl.texParameteri(target, field, reader.i32());
      gl.texParameterf(target, ANISOTROPY, reader.f32());
      const data = hasData === 1 ? viewOf(kind, reader.bytes().slice()) : new Uint8Array();
      if (hasData === 1) {
        if (target === gl.TEXTURE_CUBE_MAP) {
          let at = 0;
          for (let level = 0; level < levels; level += 1) {
            const side = Math.max(1, width >> level);
            for (let face = 0; face < 6; face += 1) {
              gl.texSubImage2D(gl.TEXTURE_CUBE_MAP_POSITIVE_X + face, level, 0, 0, side, side, format, kind, data, at);
              at += side * side * 4;
            }
          }
        } else if (depth > 0) gl.texSubImage3D(target, 0, 0, 0, 0, width, height, depth, format, kind, data);
        else gl.texSubImage2D(target, 0, 0, 0, width, height, format, kind, data);
        if (levels > 1 && target !== gl.TEXTURE_CUBE_MAP) gl.generateMipmap(target);
      }
      return { object, target, format, kind, width, data };
    });
    const renderbuffers = reader.list(() => {
      const [samples, format, width, height] = reader.ints(4) as unknown as [number, number, number, number];
      const renderbuffer = gl.createRenderbuffer();
      gl.bindRenderbuffer(gl.RENDERBUFFER, renderbuffer);
      gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, format, width, height);
      return renderbuffer;
    });
    this.#framebuffers = reader.list(() => {
      const framebuffer = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
      const drawsColor = reader.u32() === 1;
      for (let left = reader.u32(); left > 0; left -= 1) {
        const attachment = reader.u32();
        const isTexture = reader.u32() === 1;
        const id = reader.u32();
        if (isTexture) {
          const { target, object } = this.textures[id]!;
          gl.framebufferTexture2D(gl.FRAMEBUFFER, attachment, target, object, 0);
        } else gl.framebufferRenderbuffer(gl.FRAMEBUFFER, attachment, gl.RENDERBUFFER, renderbuffers[id]!);
      }
      if (!drawsColor) gl.drawBuffers([gl.NONE]);
      return framebuffer;
    });
  }

  isCompiled(): boolean {
    return this.programs.every(({ object }) => this.gl.getProgramParameter(object, COMPLETION_STATUS) !== false);
  }

  findUniforms(): void {
    const { gl } = this;
    for (const program of this.programs) {
      if (!gl.getProgramParameter(program.object, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program.object)!);
      program.locations = program.names.map((name) => gl.getUniformLocation(program.object, name));
    }
  }

  useProgram(program: number): void {
    if (this.#boundProgram === program) return;
    this.#boundProgram = program;
    this.gl.useProgram(this.programs[program]!.object);
  }

  useVertexArray(vertexArray: number): void {
    if (this.#boundVertexArray === vertexArray) return;
    this.#boundVertexArray = vertexArray;
    this.gl.bindVertexArray(this.#vertexArrays[vertexArray]!);
  }

  #activate(unit: number): void {
    if (this.#activeUnit === unit) return;
    this.#activeUnit = unit;
    this.gl.activeTexture(0x84c0 + unit);
  }

  useTexture(unit: number, target: number, texture: number): void {
    if (this.#boundTextures[unit] === texture) return;
    this.#boundTextures[unit] = texture;
    this.#activate(unit);
    this.gl.bindTexture(target, texture < 0 ? null : this.textures[texture]!.object);
  }

  uploadRows(texture: number, first: number, last: number): void {
    const { target, format, kind, width, data } = this.textures[texture]!;
    this.useTexture(UPLOAD_UNIT, target, texture);
    this.#activate(UPLOAD_UNIT);
    const rowLength = width * (format === 0x1908 ? 4 : 1);
    this.gl.texSubImage2D(target, 0, 0, first, width, last + 1 - first, format, kind, data, first * rowLength);
  }

  useState(id: number, next: Value): void {
    if (this.#stateId === id) return;
    this.#stateId = id;
    const { gl } = this;
    const previous = this.#state;
    const changed = (from: number, to: number) => {
      for (let at = from; at < to; at += 1) if (previous[at] !== next[at]) return true;
      return false;
    };
    for (let index = 0; index < CAPABILITIES.length; index += 1) {
      if (previous[index] === next[index]) continue;
      if (next[index] === 1) gl.enable(CAPABILITIES[index]!);
      else gl.disable(CAPABILITIES[index]!);
    }
    if (changed(7, 8)) gl.cullFace(next[7]!);
    if (changed(8, 9)) gl.frontFace(next[8]!);
    if (changed(9, 10)) gl.depthMask(next[9] === 1);
    if (changed(10, 11)) gl.depthFunc(next[10]!);
    if (changed(11, 13)) gl.blendEquationSeparate(next[11]!, next[12]!);
    if (changed(13, 17)) gl.blendFuncSeparate(next[13]!, next[14]!, next[15]!, next[16]!);
    if (changed(17, 18)) {
      const mask = next[17]!;
      gl.colorMask((mask & 1) !== 0, (mask & 2) !== 0, (mask & 4) !== 0, (mask & 8) !== 0);
    }
    if (changed(18, 20)) gl.polygonOffset(next[18]!, next[19]!);
    previous.set(next);
  }

  setFloats({ locations, kinds }: Program, uniform: number, data: Float32Array): void {
    const location = locations[uniform]!;
    const { gl } = this;
    switch (kinds[uniform]) {
      case 0x1406:
        gl.uniform1fv(location, data);
        return;
      case 0x8b50:
        gl.uniform2fv(location, data);
        return;
      case 0x8b51:
        gl.uniform3fv(location, data);
        return;
      case 0x8b52:
        gl.uniform4fv(location, data);
        return;
      case 0x8b5b:
        gl.uniformMatrix3fv(location, false, data);
        return;
      default:
        gl.uniformMatrix4fv(location, false, data);
    }
  }

  setValue(program: Program, uniform: number, value: Value): void {
    if (value instanceof Float32Array) this.setFloats(program, uniform, value);
    else this.gl.uniform1iv(program.locations[uniform]!, value);
  }

  bindFramebuffer(target: number, framebuffer: number): void {
    this.gl.bindFramebuffer(target, framebuffer < 0 ? null : this.#framebuffers[framebuffer]!);
  }

  drawMany(mode: number, counts: Int32Array, starts: Int32Array, count: number): void {
    this.#multiDraw.multiDrawElementsWEBGL(mode, counts, 0, 0x1405, starts, 0, count);
  }
}
