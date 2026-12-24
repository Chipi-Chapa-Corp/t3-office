import * as THREE from "three";
import type { GlState } from "./glState.ts";
import type { TextureStore } from "./textures.ts";

interface GpuTarget {
  readonly resolved: WebGLFramebuffer;
  readonly multisampled: WebGLFramebuffer | null;
  readonly renderbuffers: readonly WebGLRenderbuffer[];
  readonly depthTexture: THREE.DepthTexture | null;
  release(): void;
}

export class TargetStore {
  readonly #state: GlState;
  readonly #textures: TextureStore;
  readonly #targets = new Map<THREE.WebGLRenderTarget, GpuTarget>();

  constructor(state: GlState, textures: TextureStore) {
    this.#state = state;
    this.#textures = textures;
    for (const name of ["EXT_color_buffer_float", "EXT_color_buffer_half_float"]) state.gl.getExtension(name);
  }

  bind(target: THREE.WebGLRenderTarget, layer: number, level: number): void {
    const { gl } = this.#state;
    let built = this.#targets.get(target);
    if (built && built.depthTexture !== target.depthTexture) {
      built.release();
      built = undefined;
    }
    built ??= this.#build(target);
    this.#state.bindFramebuffer(built.multisampled ?? built.resolved);
    if (target instanceof THREE.WebGLCubeRenderTarget) {
      const handle = this.#textures.handleOf(target.texture);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_CUBE_MAP_POSITIVE_X + layer, handle, level);
    } else if (target instanceof THREE.WebGL3DRenderTarget) {
      gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, this.#textures.handleOf(target.texture), level, layer);
    }
  }

  finish(target: THREE.WebGLRenderTarget): void {
    const { gl } = this.#state;
    const { resolved, multisampled } = this.#targets.get(target)!;
    if (multisampled) {
      const { width, height } = target;
      const resolvesDepth = target.depthBuffer && target.resolveDepthBuffer;
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, multisampled);
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, resolved);
      const mask = gl.COLOR_BUFFER_BIT | (resolvesDepth ? gl.DEPTH_BUFFER_BIT : 0);
      gl.blitFramebuffer(0, 0, width, height, 0, 0, width, height, mask, gl.NEAREST);
      gl.invalidateFramebuffer(gl.READ_FRAMEBUFFER, [gl.COLOR_ATTACHMENT0, ...(target.depthBuffer ? [gl.DEPTH_ATTACHMENT] : [])]);
      gl.bindFramebuffer(gl.FRAMEBUFFER, multisampled);
    }
    if (target.texture.generateMipmaps && target.texture.mipmapsAutoUpdate) {
      const kind = target instanceof THREE.WebGLCubeRenderTarget ? gl.TEXTURE_CUBE_MAP : gl.TEXTURE_2D;
      this.#state.bindTexture(0, kind, this.#textures.handleOf(target.texture));
      this.#state.activateUnit(0);
      gl.generateMipmap(kind);
    }
  }

  dispose(): void {
    for (const { release } of [...this.#targets.values()]) release();
  }

  #build(target: THREE.WebGLRenderTarget): GpuTarget {
    const { gl } = this.#state;
    const { width, height, texture, depthTexture, depthBuffer } = target;
    const samples = Math.min(target.samples, gl.getParameter(gl.MAX_SAMPLES) as number);
    const isShadowMap = depthTexture !== null && depthTexture.compareFunction !== null;
    const renderbuffers: WebGLRenderbuffer[] = [];
    const attachBuffer = (attachment: number, format: number, count: number) => {
      const buffer = gl.createRenderbuffer();
      gl.bindRenderbuffer(gl.RENDERBUFFER, buffer);
      if (count > 0) gl.renderbufferStorageMultisample(gl.RENDERBUFFER, count, format, width, height);
      else gl.renderbufferStorage(gl.RENDERBUFFER, format, width, height);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, attachment, gl.RENDERBUFFER, buffer);
      renderbuffers.push(buffer);
    };
    const depthFormat = depthTexture ? this.#textures.formatOf(depthTexture).internal : gl.DEPTH_COMPONENT24;
    const resolved = gl.createFramebuffer();
    this.#state.bindFramebuffer(resolved);
    if (isShadowMap) {
      gl.drawBuffers([gl.NONE]);
      gl.readBuffer(gl.NONE);
    } else this.#allocateColor(target);
    if (depthTexture) {
      const handle = this.#textures.adopt(depthTexture, gl.TEXTURE_2D);
      const { internal } = this.#textures.formatOf(depthTexture);
      this.#state.bindTexture(0, gl.TEXTURE_2D, handle);
      this.#state.activateUnit(0);
      depthTexture.isRenderTargetTexture = true;
      this.#textures.applySampling(depthTexture, gl.TEXTURE_2D);
      gl.texStorage2D(gl.TEXTURE_2D, 1, internal, width, height);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, handle, 0);
    } else if (depthBuffer && samples === 0) attachBuffer(gl.DEPTH_ATTACHMENT, depthFormat, 0);
    let multisampled: WebGLFramebuffer | null = null;
    if (samples > 0) {
      multisampled = gl.createFramebuffer();
      this.#state.bindFramebuffer(multisampled);
      attachBuffer(gl.COLOR_ATTACHMENT0, this.#textures.formatOf(texture).internal, samples);
      if (depthBuffer) attachBuffer(gl.DEPTH_ATTACHMENT, depthFormat, samples);
    }
    const release = () => {
      target.removeEventListener("dispose", release);
      this.#targets.delete(target);
      for (const framebuffer of [resolved, multisampled]) {
        if (!framebuffer) continue;
        this.#state.forgetFramebuffer(framebuffer);
        gl.deleteFramebuffer(framebuffer);
      }
      for (const buffer of renderbuffers) gl.deleteRenderbuffer(buffer);
      this.#textures.forget(texture);
      if (depthTexture) this.#textures.forget(depthTexture);
    };
    target.addEventListener("dispose", release);
    const built: GpuTarget = { resolved, multisampled, renderbuffers, depthTexture, release };
    this.#targets.set(target, built);
    return built;
  }

  #allocateColor(target: THREE.WebGLRenderTarget): void {
    const { gl } = this.#state;
    const { texture, width, height } = target;
    const { internal } = this.#textures.formatOf(texture);
    const kind =
      target instanceof THREE.WebGLCubeRenderTarget
        ? gl.TEXTURE_CUBE_MAP
        : target instanceof THREE.WebGL3DRenderTarget
          ? gl.TEXTURE_3D
          : gl.TEXTURE_2D;
    texture.isRenderTargetTexture = true;
    const handle = this.#textures.adopt(texture, kind);
    this.#state.bindTexture(0, kind, handle);
    this.#state.activateUnit(0);
    this.#textures.applySampling(texture, kind);
    const levels = texture.generateMipmaps ? Math.floor(Math.log2(Math.max(width, height))) + 1 : Math.max(1, texture.mipmaps.length);
    if (kind === gl.TEXTURE_3D) gl.texStorage3D(kind, levels, internal, width, height, target.depth);
    else gl.texStorage2D(kind, levels, internal, width, height);
    if (kind === gl.TEXTURE_2D) gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, kind, handle, 0);
  }
}
