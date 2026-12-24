import * as THREE from "three";
import { ViewVolume } from "../render/viewVolume.ts";

const measured = new WeakMap<THREE.BufferGeometry, THREE.Sphere>();
const local = new THREE.Sphere();
const place = new THREE.Matrix4();

function measure(geometry: THREE.BufferGeometry): THREE.Sphere {
  const { array: points, itemSize, normalized } = geometry.getAttribute("position");
  const unit = normalized ? 1 / 0x7fff : 1;
  const low = [Infinity, Infinity, Infinity] as [number, number, number];
  const high = [-Infinity, -Infinity, -Infinity] as [number, number, number];
  for (let i = 0; i < points.length; i += itemSize) {
    for (let axis = 0; axis < 3; axis += 1) {
      const at = points[i + axis]!;
      if (at < low[axis]!) low[axis] = at;
      if (at > high[axis]!) high[axis] = at;
    }
  }
  const [x, y, z] = [(low[0] + high[0]) / 2, (low[1] + high[1]) / 2, (low[2] + high[2]) / 2];
  let farthest = 0;
  for (let i = 0; i < points.length; i += itemSize) {
    farthest = Math.max(farthest, (points[i]! - x) ** 2 + (points[i + 1]! - y) ** 2 + (points[i + 2]! - z) ** 2);
  }
  return new THREE.Sphere(new THREE.Vector3(x, y, z).multiplyScalar(unit), Math.sqrt(farthest) * unit);
}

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
  readonly #shapes: THREE.BufferGeometry[] = [];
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

  override addGeometry(geometry: THREE.BufferGeometry): number {
    const id = super.addGeometry(geometry);
    this.#shapes[id] = geometry;
    return id;
  }

  override getBoundingSphereAt(id: number, target: THREE.Sphere): THREE.Sphere {
    const geometry = this.#shapes[id]!;
    let sphere = measured.get(geometry);
    if (!sphere) measured.set(geometry, (sphere = measure(geometry)));
    return target.copy(sphere);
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
