import * as THREE from "three";

export type WebGL = WebGL2RenderingContext;

const UNITS = 16;

export class GlState {
  readonly gl: WebGL;
  readonly #textures: (WebGLTexture | null)[] = new Array<WebGLTexture | null>(UNITS).fill(null);
  #unit = 0;
  #program: WebGLProgram | null = null;
  #vertexArray: WebGLVertexArrayObject | null = null;
  #framebuffer: WebGLFramebuffer | null = null;
  #uniformBuffer: WebGLBuffer | null = null;
  #cull = false;
  #flipped = false;
  #isBlending = false;
  #blendFunction: THREE.Blending = THREE.NoBlending;
  #premultiplied = false;
  #depthTest = false;
  #depthMask = true;
  #depthFunction: number;
  #colorMask = true;
  #polygonOffset = false;
  #polygonFactor = 0;
  #polygonUnits = 0;
  #scissorTest = false;
  readonly #viewport = new Int32Array(4).fill(-1);
  readonly #scissor = new Int32Array(4).fill(-1);
  readonly #unpacking = new Map<number, number | boolean>();
  readonly #clearColor = new Float32Array(4);

  constructor(gl: WebGL) {
    this.gl = gl;
    this.#depthFunction = gl.LESS;
  }

  useProgram(program: WebGLProgram): void {
    if (this.#program === program) return;
    this.#program = program;
    this.gl.useProgram(program);
  }

  bindVertexArray(vertexArray: WebGLVertexArrayObject | null): void {
    if (this.#vertexArray === vertexArray) return;
    this.#vertexArray = vertexArray;
    this.gl.bindVertexArray(vertexArray);
  }

  bindFramebuffer(framebuffer: WebGLFramebuffer | null): void {
    if (this.#framebuffer === framebuffer) return;
    this.#framebuffer = framebuffer;
    this.gl.bindFramebuffer(this.gl.FRAMEBUFFER, framebuffer);
  }

  forgetFramebuffer(framebuffer: WebGLFramebuffer): void {
    if (this.#framebuffer === framebuffer) this.bindFramebuffer(null);
  }

  forgetVertexArray(vertexArray: WebGLVertexArrayObject): void {
    if (this.#vertexArray === vertexArray) this.bindVertexArray(null);
  }

  bindFrameBlock(buffer: WebGLBuffer): void {
    if (this.#uniformBuffer === buffer) return;
    this.#uniformBuffer = buffer;
    this.gl.bindBufferBase(this.gl.UNIFORM_BUFFER, 0, buffer);
  }

  bindTexture(unit: number, target: number, texture: WebGLTexture | null): void {
    if (this.#textures[unit] === texture) return;
    this.activateUnit(unit);
    this.#textures[unit] = texture;
    this.gl.bindTexture(target, texture);
  }

  activateUnit(unit: number): void {
    if (this.#unit === unit) return;
    this.#unit = unit;
    this.gl.activeTexture(this.gl.TEXTURE0 + unit);
  }

  setUnpacking(parameter: number, value: number | boolean): void {
    if (this.#unpacking.get(parameter) === value) return;
    this.#unpacking.set(parameter, value);
    this.gl.pixelStorei(parameter, value);
  }

  forgetTexture(texture: WebGLTexture): void {
    for (let unit = 0; unit < UNITS; unit += 1) {
      if (this.#textures[unit] === texture) this.#textures[unit] = null;
    }
  }

  setViewport(x: number, y: number, width: number, height: number): void {
    const current = this.#viewport;
    if (current[0] === x && current[1] === y && current[2] === width && current[3] === height) return;
    current[0] = x;
    current[1] = y;
    current[2] = width;
    current[3] = height;
    this.gl.viewport(x, y, width, height);
  }

  setScissor(isEnabled: boolean, x: number, y: number, width: number, height: number): void {
    if (this.#scissorTest !== isEnabled) {
      this.#scissorTest = isEnabled;
      this.#toggle(this.gl.SCISSOR_TEST, isEnabled);
    }
    const current = this.#scissor;
    if (!isEnabled || (current[0] === x && current[1] === y && current[2] === width && current[3] === height)) return;
    current[0] = x;
    current[1] = y;
    current[2] = width;
    current[3] = height;
    this.gl.scissor(x, y, width, height);
  }

  setClearColor(r: number, g: number, b: number, a: number): void {
    const current = this.#clearColor;
    const [red, green, blue, alpha] = [Math.fround(r), Math.fround(g), Math.fround(b), Math.fround(a)];
    if (current[0] === red && current[1] === green && current[2] === blue && current[3] === alpha) return;
    current[0] = red;
    current[1] = green;
    current[2] = blue;
    current[3] = alpha;
    this.gl.clearColor(red, green, blue, alpha);
  }

  setDepth(isTested: boolean, isWritten: boolean, depthFunction: number): void {
    if (this.#depthTest !== isTested) {
      this.#depthTest = isTested;
      this.#toggle(this.gl.DEPTH_TEST, isTested);
    }
    if (this.#depthMask !== isWritten) {
      this.#depthMask = isWritten;
      this.gl.depthMask(isWritten);
    }
    if (this.#depthFunction !== depthFunction) {
      this.#depthFunction = depthFunction;
      this.gl.depthFunc(depthFunction);
    }
  }

  setColorMask(isWritten: boolean): void {
    if (this.#colorMask === isWritten) return;
    this.#colorMask = isWritten;
    this.gl.colorMask(isWritten, isWritten, isWritten, isWritten);
  }

  setCulling(side: THREE.Side, isMirrored: boolean): void {
    const culls = side !== THREE.DoubleSide;
    if (this.#cull !== culls) {
      this.#cull = culls;
      this.#toggle(this.gl.CULL_FACE, culls);
    }
    const flips = (side === THREE.BackSide) !== isMirrored;
    if (this.#flipped !== flips) {
      this.#flipped = flips;
      this.gl.frontFace(flips ? this.gl.CW : this.gl.CCW);
    }
  }

  setPolygonOffset(isEnabled: boolean, factor: number, units: number): void {
    const { gl } = this;
    if (this.#polygonOffset !== isEnabled) {
      this.#polygonOffset = isEnabled;
      this.#toggle(gl.POLYGON_OFFSET_FILL, isEnabled);
    }
    if (!isEnabled || (this.#polygonFactor === factor && this.#polygonUnits === units)) return;
    this.#polygonFactor = factor;
    this.#polygonUnits = units;
    gl.polygonOffset(factor, units);
  }

  disableBlending(): void {
    if (this.#isBlending) this.gl.disable(this.gl.BLEND);
    this.#isBlending = false;
  }

  #blendFactorOf(factor: THREE.BlendingSrcFactor): number {
    const { gl } = this;
    switch (factor) {
      case THREE.ZeroFactor:
        return gl.ZERO;
      case THREE.OneFactor:
        return gl.ONE;
      case THREE.SrcAlphaFactor:
        return gl.SRC_ALPHA;
      case THREE.OneMinusSrcAlphaFactor:
        return gl.ONE_MINUS_SRC_ALPHA;
      default:
        throw new Error(`Unsupported blend factor ${factor}`);
    }
  }

  blendLike({ blending, premultipliedAlpha, blendSrc, blendDst, blendSrcAlpha, blendDstAlpha }: THREE.Material): void {
    const { gl } = this;
    if (!this.#isBlending) gl.enable(gl.BLEND);
    this.#isBlending = true;
    if (blending === THREE.CustomBlending) {
      this.#blendFunction = blending;
      gl.blendFuncSeparate(
        this.#blendFactorOf(blendSrc),
        this.#blendFactorOf(blendDst),
        this.#blendFactorOf(blendSrcAlpha ?? blendSrc),
        this.#blendFactorOf(blendDstAlpha ?? blendDst),
      );
      return;
    }
    if (this.#blendFunction === blending && this.#premultiplied === premultipliedAlpha) return;
    this.#blendFunction = blending;
    this.#premultiplied = premultipliedAlpha;
    const source = premultipliedAlpha ? gl.ONE : gl.SRC_ALPHA;
    if (blending === THREE.NormalBlending) {
      gl.blendFuncSeparate(source, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    } else if (blending === THREE.AdditiveBlending) {
      gl.blendFuncSeparate(source, gl.ONE, gl.ONE, gl.ONE);
    } else if (blending === THREE.MultiplyBlending && premultipliedAlpha) {
      gl.blendFuncSeparate(gl.DST_COLOR, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE);
    } else {
      throw new Error(`Unsupported blending ${blending}`);
    }
  }

  #toggle(capability: number, isEnabled: boolean): void {
    if (isEnabled) this.gl.enable(capability);
    else this.gl.disable(capability);
  }
}
