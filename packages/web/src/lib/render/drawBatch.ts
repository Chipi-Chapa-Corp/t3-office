import * as THREE from "three";
import { SURFACE_TEXELS, type BatchRecipe } from "./batchMaterial.ts";
import { GeometryArena, type GeometryRange } from "./geometryArena.ts";

export const SHADOW_ONLY_LAYER = 1;
const CAMERA_LAYERS = 1;
const SHADOW_LAYERS = 1 << SHADOW_ONLY_LAYER;
const PLANES = 6;
const RESORT_DISTANCE = 1.5;

class DrawList {
  starts = new Int32Array(0);
  counts = new Int32Array(0);
  slots = new THREE.DataTexture(new Uint32Array(1), 1, 1, THREE.RedIntegerFormat, THREE.UnsignedIntType);
  length = 0;

  resize(capacity: number): void {
    const size = Math.ceil(Math.sqrt(capacity));
    this.starts = new Int32Array(capacity);
    this.counts = new Int32Array(capacity);
    this.slots.dispose();
    this.slots = new THREE.DataTexture(
      new Uint32Array(size * size),
      size,
      size,
      THREE.RedIntegerFormat,
      THREE.UnsignedIntType,
    );
    this.slots.needsUpdate = true;
    this.length = 0;
  }
}

function floatTexture(texels: number, alignment: number): THREE.DataTexture {
  const size = Math.ceil(Math.sqrt(texels) / alignment) * alignment;
  const texture = new THREE.DataTexture(new Float32Array(size * size * 4), size, size, THREE.RGBAFormat, THREE.FloatType);
  texture.needsUpdate = true;
  return texture;
}

const sharedDepthMaterial = new THREE.MeshDepthMaterial();
const viewProjection = new THREE.Matrix4();

export class DrawBatch extends THREE.Mesh<THREE.BufferGeometry, THREE.Material> {
  readonly isBatchedMesh = true;
  readonly _colorsTexture = null;
  _matricesTexture = floatTexture(4, 4);
  _indirectTexture: THREE.DataTexture;
  _multiDrawStarts: Int32Array;
  _multiDrawCounts: Int32Array;
  _multiDrawCount = 0;

  readonly #arena: GeometryArena;
  readonly #surfaces: { value: THREE.DataTexture };
  readonly #cameraDraws = new DrawList();
  readonly #shadowDraws = new DrawList();
  readonly #planes = new Float64Array(PLANES * 4);
  readonly #freeSlots: number[] = [];
  readonly #sortedAt = new THREE.Vector3(Infinity, Infinity, Infinity);
  readonly #distances: number[] = [];
  #capacity = 0;
  #slotCount = 0;
  #casterCount = 0;
  #ranges: (GeometryRange | null)[] = [];
  #sources: (THREE.BufferGeometry | null)[] = [];
  #spheres = new Float64Array(0);
  #shown = new Uint8Array(0);
  #casts = new Uint8Array(0);
  #order: number[] = [];

  constructor(recipe: BatchRecipe) {
    const arena = new GeometryArena(recipe.attributes);
    const surfaces = { value: floatTexture(SURFACE_TEXELS, SURFACE_TEXELS) };
    super(arena.geometry, recipe.createMaterial(surfaces));
    this.#arena = arena;
    this.#surfaces = surfaces;
    this.name = `batch:${recipe.key}`;
    this.castShadow = false;
    this.receiveShadow = true;
    this.frustumCulled = false;
    this.matrixAutoUpdate = false;
    this.customDepthMaterial = sharedDepthMaterial;
    this._indirectTexture = this.#cameraDraws.slots;
    this._multiDrawStarts = this.#cameraDraws.starts;
    this._multiDrawCounts = this.#cameraDraws.counts;
  }

  get instanceCount(): number {
    return this.#slotCount - this.#freeSlots.length;
  }

  insert(source: THREE.BufferGeometry, casts: boolean, receives: boolean): number {
    const range = this.#arena.acquire(source);
    this.geometry = this.#arena.geometry;
    const slot = this.#freeSlots.pop() ?? this.#slotCount++;
    if (slot >= this.#capacity) this.#grow();
    this.#ranges[slot] = range;
    this.#sources[slot] = source;
    this.#shown[slot] = 0;
    this.#casts[slot] = casts ? 1 : 0;
    this.#casterCount += this.#casts[slot];
    this.castShadow = this.#casterCount > 0;
    this._matricesTexture.image.data!.fill(Number.NaN, slot * 16, slot * 16 + 16);
    (this.#surfaces.value.image.data as Float32Array)[(slot + 1) * SURFACE_TEXELS * 4 - 4] = receives ? 1 : 0;
    this.#order.push(slot);
    this.#sortedAt.x = Infinity;
    return slot;
  }

  drop(slot: number): void {
    this.#arena.release(this.#sources[slot]!);
    this.#ranges[slot] = null;
    this.#sources[slot] = null;
    this.#shown[slot] = 0;
    this.#casterCount -= this.#casts[slot]!;
    this.castShadow = this.#casterCount > 0;
    this.#order.splice(this.#order.indexOf(slot), 1);
    this.#freeSlots.push(slot);
  }

  show(slot: number, shown: number): void {
    this.#shown[slot] = shown;
  }

  place(slot: number, elements: readonly number[]): void {
    const data = this._matricesTexture.image.data as Float32Array;
    const at = slot * 16;
    if (
      data[at + 12] === Math.fround(elements[12]!) &&
      data[at + 14] === Math.fround(elements[14]!) &&
      data[at + 13] === Math.fround(elements[13]!) &&
      data[at] === Math.fround(elements[0]!) &&
      data[at + 1] === Math.fround(elements[1]!) &&
      data[at + 2] === Math.fround(elements[2]!) &&
      data[at + 4] === Math.fround(elements[4]!) &&
      data[at + 5] === Math.fround(elements[5]!) &&
      data[at + 6] === Math.fround(elements[6]!) &&
      data[at + 8] === Math.fround(elements[8]!) &&
      data[at + 9] === Math.fround(elements[9]!) &&
      data[at + 10] === Math.fround(elements[10]!)
    ) {
      return;
    }
    for (let i = 0; i < 16; i += 1) data[at + i] = elements[i]!;
    this._matricesTexture.needsUpdate = true;
    const { center, radius } = this.#ranges[slot]!;
    const { x, y, z } = center;
    const sphere = slot * 4;
    this.#spheres[sphere] = elements[0]! * x + elements[4]! * y + elements[8]! * z + elements[12]!;
    this.#spheres[sphere + 1] = elements[1]! * x + elements[5]! * y + elements[9]! * z + elements[13]!;
    this.#spheres[sphere + 2] = elements[2]! * x + elements[6]! * y + elements[10]! * z + elements[14]!;
    const scale = Math.max(
      elements[0]! ** 2 + elements[1]! ** 2 + elements[2]! ** 2,
      elements[4]! ** 2 + elements[5]! ** 2 + elements[6]! ** 2,
      elements[8]! ** 2 + elements[9]! ** 2 + elements[10]! ** 2,
    );
    this.#spheres[sphere + 3] = radius * Math.sqrt(scale);
  }

  paint(slot: number, surface: Float32Array): void {
    const texture = this.#surfaces.value;
    (texture.image.data as Float32Array).set(surface, slot * SURFACE_TEXELS * 4);
    texture.needsUpdate = true;
  }

  prepare(camera: THREE.Camera): boolean {
    this.#sortByDistance(camera);
    this.#select(this.#cameraDraws, camera, false);
    this.layers.mask = this.#cameraDraws.length > 0 ? CAMERA_LAYERS | SHADOW_LAYERS : SHADOW_LAYERS;
    return this.#cameraDraws.length > 0 || this.castShadow;
  }

  override onBeforeRender(): void {
    this.#bind(this.#cameraDraws);
  }

  override onBeforeShadow(
    _renderer: THREE.WebGLRenderer,
    _scene: THREE.Object3D,
    _camera: THREE.Camera,
    shadowCamera: THREE.Camera,
  ): void {
    this.#select(this.#shadowDraws, shadowCamera, true);
    this.#bind(this.#shadowDraws);
  }

  override dispose(): void {
    this.#arena.dispose();
    this.material.dispose();
    this._matricesTexture.dispose();
    this.#surfaces.value.dispose();
    this.#cameraDraws.slots.dispose();
    this.#shadowDraws.slots.dispose();
  }

  #sortByDistance(camera: THREE.Camera): void {
    const eye = camera.matrixWorld.elements;
    const x = eye[12]!;
    const y = eye[13]!;
    const z = eye[14]!;
    if (Math.hypot(this.#sortedAt.x - x, this.#sortedAt.y - y, this.#sortedAt.z - z) < RESORT_DISTANCE) return;
    this.#sortedAt.set(x, y, z);
    const spheres = this.#spheres;
    const distances = this.#distances;
    for (const slot of this.#order) {
      distances[slot] = (spheres[slot * 4]! - x) ** 2 + (spheres[slot * 4 + 1]! - y) ** 2 + (spheres[slot * 4 + 2]! - z) ** 2;
    }
    this.#order.sort((a, b) => distances[a]! - distances[b]!);
  }

  #select(list: DrawList, camera: THREE.Camera, castersOnly: boolean): void {
    viewProjection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    const m = viewProjection.elements;
    const planes = this.#planes;
    for (let plane = 0; plane < PLANES; plane += 1) {
      const row = plane >> 1;
      const sign = plane & 1 ? -1 : 1;
      const a = m[3]! + sign * m[row]!;
      const b = m[7]! + sign * m[4 + row]!;
      const c = m[11]! + sign * m[8 + row]!;
      const d = m[15]! + sign * m[12 + row]!;
      const inverseLength = 1 / Math.sqrt(a * a + b * b + c * c);
      planes[plane * 4] = a * inverseLength;
      planes[plane * 4 + 1] = b * inverseLength;
      planes[plane * 4 + 2] = c * inverseLength;
      planes[plane * 4 + 3] = d * inverseLength;
    }
    const { starts, counts, slots } = list;
    const slotData = slots.image.data as Uint32Array;
    const spheres = this.#spheres;
    const shown = this.#shown;
    const casts = this.#casts;
    const order = this.#order;
    let length = 0;
    let changed = false;
    for (let i = 0; i < order.length; i += 1) {
      const slot = order[i]!;
      if (shown[slot] === 0 || (castersOnly && casts[slot] === 0)) continue;
      const at = slot * 4;
      const x = spheres[at]!;
      const y = spheres[at + 1]!;
      const z = spheres[at + 2]!;
      const reach = -spheres[at + 3]!;
      if (
        planes[0]! * x + planes[1]! * y + planes[2]! * z + planes[3]! < reach ||
        planes[4]! * x + planes[5]! * y + planes[6]! * z + planes[7]! < reach ||
        planes[8]! * x + planes[9]! * y + planes[10]! * z + planes[11]! < reach ||
        planes[12]! * x + planes[13]! * y + planes[14]! * z + planes[15]! < reach ||
        planes[16]! * x + planes[17]! * y + planes[18]! * z + planes[19]! < reach ||
        planes[20]! * x + planes[21]! * y + planes[22]! * z + planes[23]! < reach
      ) {
        continue;
      }
      const range = this.#ranges[slot]!;
      starts[length] = range.indexStart * 4;
      counts[length] = range.indexCount;
      if (slotData[length] !== slot) {
        slotData[length] = slot;
        changed = true;
      }
      length += 1;
    }
    if (changed) slots.needsUpdate = true;
    list.length = length;
  }

  #bind(list: DrawList): void {
    this._indirectTexture = list.slots;
    this._multiDrawStarts = list.starts;
    this._multiDrawCounts = list.counts;
    this._multiDrawCount = list.length;
  }

  #grow(): void {
    const capacity = Math.max(16, this.#capacity * 2);
    const matrices = floatTexture(capacity * 4, 4);
    (matrices.image.data as Float32Array).set(this._matricesTexture.image.data as Float32Array);
    this._matricesTexture.dispose();
    this._matricesTexture = matrices;
    const surfaces = floatTexture(capacity * SURFACE_TEXELS, SURFACE_TEXELS);
    (surfaces.image.data as Float32Array).set(this.#surfaces.value.image.data as Float32Array);
    this.#surfaces.value.dispose();
    this.#surfaces.value = surfaces;
    const spheres = new Float64Array(capacity * 4);
    spheres.set(this.#spheres);
    this.#spheres = spheres;
    const shown = new Uint8Array(capacity);
    shown.set(this.#shown);
    this.#shown = shown;
    const casts = new Uint8Array(capacity);
    casts.set(this.#casts);
    this.#casts = casts;
    this.#cameraDraws.resize(capacity);
    this.#shadowDraws.resize(capacity);
    this.#capacity = capacity;
  }
}
