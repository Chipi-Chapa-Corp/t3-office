import * as THREE from "three";
import type { SceneRenderer } from "./sceneRenderer.ts";

const SCREEN_CAMERA = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
const SCREEN_TRIANGLE = new THREE.BufferGeometry()
  .setAttribute("position", new THREE.Float32BufferAttribute([-1, 3, 0, -1, -1, 0, 3, -1, 0], 3))
  .setAttribute("uv", new THREE.Float32BufferAttribute([0, 2, 0, 0, 2, 0], 2));

export class FullScreenQuad {
  readonly #mesh: THREE.Mesh<THREE.BufferGeometry, THREE.Material>;

  constructor(material: THREE.Material) {
    this.#mesh = new THREE.Mesh(SCREEN_TRIANGLE, material);
    this.#mesh.frustumCulled = false;
    this.#mesh.matrixWorldAutoUpdate = false;
  }

  get material(): THREE.Material {
    return this.#mesh.material;
  }

  set material(material: THREE.Material) {
    this.#mesh.material = material;
  }

  render(renderer: SceneRenderer): void {
    renderer.render(this.#mesh, SCREEN_CAMERA);
  }

  compile(renderer: SceneRenderer): void {
    renderer.compile(this.#mesh, SCREEN_CAMERA);
  }
}

export abstract class Pass {
  enabled = true;
  needsSwap = true;
  renderToScreen = false;

  setSize(_width: number, _height: number): void {}

  abstract render(renderer: SceneRenderer, writeBuffer: THREE.WebGLRenderTarget, readBuffer: THREE.WebGLRenderTarget): void;

  abstract dispose(): void;
}

export class RenderPass extends Pass {
  override needsSwap = false;

  constructor(
    readonly scene: THREE.Scene,
    readonly camera: THREE.Camera,
  ) {
    super();
  }

  override render(renderer: SceneRenderer, _writeBuffer: THREE.WebGLRenderTarget, readBuffer: THREE.WebGLRenderTarget): void {
    renderer.setRenderTarget(this.renderToScreen ? null : readBuffer);
    if (this.scene.background === null) renderer.clear();
    renderer.render(this.scene, this.camera);
  }

  override dispose(): void {}
}

interface ShaderDefinition {
  readonly uniforms: Record<string, THREE.IUniform>;
  readonly vertexShader: string;
  readonly fragmentShader: string;
}

export class ShaderPass extends Pass {
  readonly material: THREE.ShaderMaterial;
  readonly uniforms: Record<string, THREE.IUniform>;
  readonly quad: FullScreenQuad;

  constructor({ uniforms, vertexShader, fragmentShader }: ShaderDefinition) {
    super();
    this.uniforms = THREE.UniformsUtils.clone(uniforms);
    this.material = new THREE.ShaderMaterial({ uniforms: this.uniforms, vertexShader, fragmentShader });
    this.quad = new FullScreenQuad(this.material);
  }

  override render(renderer: SceneRenderer, writeBuffer: THREE.WebGLRenderTarget, readBuffer: THREE.WebGLRenderTarget): void {
    this.uniforms.tDiffuse!.value = readBuffer.texture;
    renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer);
    this.quad.render(renderer);
  }

  override dispose(): void {
    this.material.dispose();
  }
}

export class PassChain {
  readonly passes: Pass[] = [];
  readonly renderTarget1: THREE.WebGLRenderTarget;
  readonly renderTarget2: THREE.WebGLRenderTarget;
  readBuffer: THREE.WebGLRenderTarget;
  writeBuffer: THREE.WebGLRenderTarget;
  readonly #renderer: SceneRenderer;

  constructor(renderer: SceneRenderer, target: THREE.WebGLRenderTarget) {
    this.#renderer = renderer;
    this.renderTarget1 = target;
    this.renderTarget2 = target.clone();
    this.writeBuffer = this.renderTarget1;
    this.readBuffer = this.renderTarget2;
  }

  addPass(pass: Pass): void {
    this.insertPass(pass, this.passes.length);
  }

  insertPass(pass: Pass, index: number): void {
    this.passes.splice(index, 0, pass);
    pass.setSize(this.renderTarget1.width, this.renderTarget1.height);
  }

  setSize(width: number, height: number): void {
    this.renderTarget1.setSize(width, height);
    this.renderTarget2.setSize(width, height);
    for (const pass of this.passes) pass.setSize(width, height);
  }

  render(): void {
    const last = this.passes.findLast(({ enabled }) => enabled);
    for (const pass of this.passes) {
      if (!pass.enabled) continue;
      pass.renderToScreen = pass === last;
      pass.render(this.#renderer, this.writeBuffer, this.readBuffer);
      if (pass.needsSwap) [this.readBuffer, this.writeBuffer] = [this.writeBuffer, this.readBuffer];
    }
  }

  dispose(): void {
    this.renderTarget1.dispose();
    this.renderTarget2.dispose();
    for (const pass of this.passes) pass.dispose();
  }
}
