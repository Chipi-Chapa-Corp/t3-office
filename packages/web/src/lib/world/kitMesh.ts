import * as THREE from "three";
import { ViewVolume } from "../render/viewVolume.ts";

const local = new THREE.Sphere();

export class KitMesh extends THREE.BatchedMesh {
  declare readonly _multiDrawStarts: Int32Array;
  declare readonly _multiDrawCounts: Int32Array;
  declare readonly _indirectTexture: THREE.DataTexture;
  declare _multiDrawCount: number;
  readonly #view = new ViewVolume();
  readonly #spheres: Float32Array;
  readonly #ranges: { readonly start: number; readonly count: number }[] = [];
  #isStale = true;

  constructor(count: number, vertices: number, indices: number, material: THREE.Material) {
    super(count, vertices, indices, material);
    this.#spheres = new Float32Array(count * 4);
  }

  override addInstance(geometry: number): number {
    const instance = super.addInstance(geometry);
    const { start, count } = this.getGeometryRangeAt(geometry)!;
    this.#ranges[instance] = { start: start * this.geometry.index!.array.BYTES_PER_ELEMENT, count };
    return instance;
  }

  override setMatrixAt(instance: number, matrix: THREE.Matrix4): this {
    super.setMatrixAt(instance, matrix);
    this.getBoundingSphereAt(this.getGeometryIdAt(instance), local)!.applyMatrix4(matrix);
    const at = instance * 4;
    local.center.toArray(this.#spheres, at);
    this.#spheres[at + 3] = local.radius;
    this.#isStale = true;
    return this;
  }

  override setVisibleAt(instance: number, isVisible: boolean): this {
    super.setVisibleAt(instance, isVisible);
    this.#isStale = true;
    return this;
  }

  override onBeforeRender(_renderer: THREE.WebGLRenderer, _scene: THREE.Scene, camera: THREE.Camera): void {
    this.#select(camera);
  }

  override onBeforeShadow(_renderer: THREE.WebGLRenderer, _scene: THREE.Object3D, _camera: THREE.Camera, shadowCamera: THREE.Camera): void {
    this.#select(shadowCamera);
  }

  #select(camera: THREE.Camera): void {
    if (!this.#view.follow(camera) && !this.#isStale) return;
    this.#isStale = false;
    const { _multiDrawStarts: starts, _multiDrawCounts: counts, _indirectTexture: drawn } = this;
    const instances = drawn.image.data as Uint32Array;
    let length = 0;
    this.#ranges.forEach(({ start, count }, instance) => {
      if (!this.getVisibleAt(instance) || !this.#view.contains(this.#spheres, instance)) return;
      starts[length] = start;
      counts[length] = count;
      if (instances[length] !== instance) {
        instances[length] = instance;
        drawn.needsUpdate = true;
      }
      length += 1;
    });
    this._multiDrawCount = length;
  }
}
