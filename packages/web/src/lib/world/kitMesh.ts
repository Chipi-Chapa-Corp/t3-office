import * as THREE from "three";
import { ViewVolume } from "../render/viewVolume.ts";
import { type PackedKit, TO_UNIT } from "./kitFormat.ts";

const local = new THREE.Sphere();
const place = new THREE.Matrix4();

export class Kit {
  readonly geometry = new THREE.BufferGeometry();
  readonly ranges: readonly { readonly boundingBox: THREE.Box3 }[];
  readonly #ids: ReadonlyMap<string, number>;
  readonly #models: PackedKit["models"];
  readonly #position: PackedKit["position"];
  readonly #index: PackedKit["index"];

  constructor({ position, normal, tone, index, models }: PackedKit) {
    this.#position = position;
    this.#index = index;
    this.geometry.setAttribute("position", new THREE.BufferAttribute(position, 4, true));
    this.geometry.setAttribute("facing", new THREE.BufferAttribute(normal, 4, true));
    this.geometry.setAttribute("tone", new THREE.BufferAttribute(tone, 4, true));
    this.geometry.setIndex(new THREE.BufferAttribute(index, 1));
    this.#models = models;
    this.#ids = new Map(models.map(({ name }, id) => [name, id]));
    this.ranges = models.map(({ start, count, low, high, radius }) => {
      const boundingBox = new THREE.Box3(new THREE.Vector3(...low), new THREE.Vector3(...high));
      return { start, count, active: true, boundingBox, boundingSphere: new THREE.Sphere(boundingBox.getCenter(new THREE.Vector3()), radius) };
    });
  }

  idOf(name: string): number | undefined {
    return this.#ids.get(name);
  }

  idsOf(isWanted: (name: string) => boolean): ReadonlySet<number> {
    return new Set([...this.#ids].flatMap(([name, id]) => (isWanted(name) ? [id] : [])));
  }

  modelOf(name: string): PackedKit["models"][number] {
    return this.#models[this.#ids.get(name)!]!;
  }

  trianglesOf(name: string): Float32Array {
    const { start, count } = this.modelOf(name);
    const corners = new Float32Array(count * 3);
    for (let i = 0; i < corners.length; i += 1) corners[i] = this.#position[this.#index[start + Math.floor(i / 3)]! * 4 + (i % 3)]! / TO_UNIT;
    return corners;
  }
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
  readonly #order: Uint32Array;
  readonly #nearness: Float64Array;
  #isStale = true;

  constructor({ geometry, ranges }: Pick<Kit, "geometry" | "ranges">, count: number, material: THREE.Material) {
    super(count, 0, 0, material);
    this.geometry = geometry;
    Object.assign(this, { _geometryInfo: ranges, _geometryCount: ranges.length, _geometryInitialized: true });
    this.frustumCulled = false;
    this.boundingSphere = new THREE.Sphere();
    this.userData.sharedMaterial = true;
    this.#spheres = new Float32Array(count * 4);
    this.#starts = new Int32Array(count);
    this.#counts = new Int32Array(count);
    this.#shown = new Uint8Array(count);
    this.#order = Uint32Array.from({ length: count }, (_, instance) => instance);
    this.#nearness = new Float64Array(count);
    this._indirectTexture.needsUpdate = true;
  }

  drawNearestFirst(eye: THREE.Vector3): void {
    const spheres = this.#spheres;
    const nearness = this.#nearness;
    const { length } = nearness;
    for (let instance = 0; instance < length; instance += 1) {
      const x = spheres[instance * 4]! - eye.x;
      const y = spheres[instance * 4 + 1]! - eye.y;
      const z = spheres[instance * 4 + 2]! - eye.z;
      nearness[instance] = Math.floor(x * x + y * y + z * z) * length + instance;
    }
    nearness.sort();
    for (let turn = 0; turn < length; turn += 1) this.#order[turn] = nearness[turn]! % length;
    this.#isStale = true;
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

  instancesIn(around: THREE.Box3): number[] {
    const found: number[] = [];
    for (let instance = 0; instance < this.#shown.length; instance += 1) {
      if (this.#shown[instance] === 0) continue;
      local.center.fromArray(this.#spheres, instance * 4);
      local.radius = this.#spheres[instance * 4 + 3]!;
      if (local.intersectsBox(around)) found.push(instance);
    }
    return found;
  }

  override onBeforeRender(_renderer: THREE.WebGLRenderer, _scene: THREE.Scene, camera: THREE.Camera): void {
    this.#select(camera);
  }

  override onBeforeShadow(_renderer: THREE.WebGLRenderer, _scene: THREE.Object3D, _camera: THREE.Camera, shadowCamera: THREE.Camera): void {
    this.#select(shadowCamera);
  }

  override dispose(): void {
    this.geometry = new THREE.BufferGeometry();
    super.dispose();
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
    for (let turn = 0; turn < shown.length; turn += 1) {
      const instance = this.#order[turn]!;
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
