import * as THREE from "three";
import { ViewVolume } from "../render/viewVolume.ts";

const local = new THREE.Sphere();
const place = new THREE.Matrix4();

export class KitMesh extends THREE.BatchedMesh {
  declare readonly _multiDrawStarts: Int32Array;
  declare readonly _multiDrawCounts: Int32Array;
  declare readonly _indirectTexture: THREE.DataTexture;
  declare _multiDrawCount: number;
  readonly #view = new ViewVolume();
  readonly #spheres: Float32Array;
  readonly #starts: Int32Array;
  readonly #counts: Int32Array;
  readonly #shown: Uint8Array;
  #isStale = true;

  constructor(count: number, vertices: number, indices: number, material: THREE.Material) {
    super(count, vertices, indices, material);
    this.frustumCulled = false;
    this.boundingSphere = new THREE.Sphere();
    this.#spheres = new Float32Array(count * 4);
    this.#starts = new Int32Array(count);
    this.#counts = new Int32Array(count);
    this.#shown = new Uint8Array(count);
    this._indirectTexture.needsUpdate = true;
  }

  override addInstance(geometry: number): number {
    const instance = super.addInstance(geometry);
    this.#shape(instance, geometry);
    this.#shown[instance] = 1;
    return instance;
  }

  override setGeometryIdAt(instance: number, geometry: number): this {
    super.setGeometryIdAt(instance, geometry);
    this.#shape(instance, geometry);
    return this.setMatrixAt(instance, this.getMatrixAt(instance, place));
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
    this.#shown[instance] = isVisible ? 1 : 0;
    this.#isStale = true;
    return this;
  }

  override onBeforeRender(_renderer: THREE.WebGLRenderer, _scene: THREE.Scene, camera: THREE.Camera): void {
    this.#select(camera);
  }

  override onBeforeShadow(_renderer: THREE.WebGLRenderer, _scene: THREE.Object3D, _camera: THREE.Camera, shadowCamera: THREE.Camera): void {
    this.#select(shadowCamera);
  }

  #shape(instance: number, geometry: number): void {
    const { start, count } = this.getGeometryRangeAt(geometry)!;
    this.#starts[instance] = start * this.geometry.index!.array.BYTES_PER_ELEMENT;
    this.#counts[instance] = count;
  }

  #select(camera: THREE.Camera): void {
    if (!this.#view.follow(camera) && !this.#isStale) return;
    this.#isStale = false;
    const { _multiDrawStarts: starts, _multiDrawCounts: counts, _indirectTexture: drawn } = this;
    const instances = drawn.image.data as Uint32Array;
    const shown = this.#shown;
    let length = 0;
    for (let instance = 0; instance < shown.length; instance += 1) {
      if (shown[instance] === 0 || !this.#view.contains(this.#spheres, instance)) continue;
      starts[length] = this.#starts[instance]!;
      counts[length] = this.#counts[instance]!;
      if (instances[length] !== instance) {
        instances[length] = instance;
        drawn.needsUpdate = true;
      }
      length += 1;
    }
    this._multiDrawCount = length;
  }
}
