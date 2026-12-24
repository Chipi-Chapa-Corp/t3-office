import * as THREE from "three";
import { ViewVolume } from "../render/viewVolume.ts";
import type { PackedKit, PackedModel } from "./kitFormat.ts";

const local = new THREE.Sphere();
const place = new THREE.Matrix4();

const WITHIN_SIGHT = 90;
const WITHIN_REACH = 25;
const AT_ONCE = 12;
const LARGER = 1.5;
export const NOTHING_ID = 0;
const NOTHING: PackedModel = { name: "", start: 0, count: 0, low: [0, 0, 0], high: [0, 0, 0], radius: 0 };

type Carve = (names: readonly string[]) => Promise<PackedKit>;

export interface Customer {
  readonly isServed: boolean;
  wishesFrom(eye: THREE.Vector3): Iterable<readonly [asset: string, distance: number]>;
  fill(): void;
}

const refuse: Carve = ([name]) => Promise.reject(new Error(`Nobody carves ${name}`));

function append(attribute: THREE.BufferAttribute, used: number, more: ArrayLike<number>): void {
  attribute.array.set(more, used);
  attribute.addUpdateRange(used, more.length);
  attribute.needsUpdate = true;
}

function enlarge({ array, itemSize, normalized }: THREE.BufferAttribute, length: number): THREE.BufferAttribute {
  const larger = new (array.constructor as new (length: number) => typeof array)(Math.ceil(length / itemSize) * itemSize);
  larger.set(array);
  return new THREE.BufferAttribute(larger, itemSize, normalized);
}

export class Kit {
  readonly geometry = new THREE.BufferGeometry();
  readonly ranges: { readonly boundingBox: THREE.Box3 }[] = [];
  readonly #carve: Carve;
  readonly #ids = new Map<string, number>();
  readonly #models: PackedModel[] = [];
  readonly #customers = new Set<Customer>();
  #vertices: number;
  #corners: number;
  #isCarving = false;
  #arrived: PackedKit | null = null;
  #isShort = false;

  constructor({ position, normal, tone, index, vertices, corners, models }: PackedKit, carve: Carve = refuse) {
    this.geometry.setAttribute("position", new THREE.BufferAttribute(position, 4, true));
    this.geometry.setAttribute("facing", new THREE.BufferAttribute(normal, 4, true));
    this.geometry.setAttribute("tone", new THREE.BufferAttribute(tone, 4, true));
    this.geometry.setIndex(new THREE.BufferAttribute(index, 1));
    this.#vertices = vertices;
    this.#corners = corners;
    this.#carve = carve;
    this.#list([NOTHING, ...models]);
  }

  get isShort(): boolean {
    return this.#isShort;
  }

  await(customer: Customer): void {
    this.#customers.add(customer);
  }

  forget(customer: Customer): void {
    this.#customers.delete(customer);
  }

  serve(eye: THREE.Vector3): boolean {
    const goods = this.#arrived;
    if (goods) {
      this.#add(goods);
      for (const customer of this.#customers) {
        customer.fill();
        if (customer.isServed) this.#customers.delete(customer);
      }
      this.#arrived = null;
    }
    if (!this.#isCarving) this.#order(eye);
    return goods !== null;
  }

  idOf(name: string): number | undefined {
    return this.#ids.get(name);
  }

  idsOf(isWanted: (name: string) => boolean): ReadonlySet<number> {
    return new Set([...this.#ids].flatMap(([name, id]) => (isWanted(name) ? [id] : [])));
  }

  modelOf(name: string): PackedModel {
    return this.#models[this.#ids.get(name)!]!;
  }

  #order(eye: THREE.Vector3): void {
    const nearest = new Map<string, number>();
    for (const customer of this.#customers) {
      for (const [asset, distance] of customer.wishesFrom(eye)) if (distance < (nearest.get(asset) ?? WITHIN_SIGHT)) nearest.set(asset, distance);
    }
    const wanted = [...nearest].toSorted(([, a], [, b]) => a - b).slice(0, AT_ONCE);
    this.#isShort = wanted.length > 0 && wanted[0]![1] < WITHIN_REACH;
    if (wanted.length === 0) return;
    this.#isCarving = true;
    void this.#carve(wanted.map(([asset]) => asset)).then(
      (goods) => {
        this.#arrived = goods;
        this.#isCarving = false;
      },
      (failure: unknown) => {
        this.#isShort = false;
        throw failure;
      },
    );
  }

  #list(models: readonly PackedModel[]): void {
    for (const model of models) {
      const { name, start, count, low, high, radius } = model;
      const boundingBox = new THREE.Box3(new THREE.Vector3(...low), new THREE.Vector3(...high));
      this.#ids.set(name, this.ranges.length);
      this.#models.push(model);
      this.ranges.push(Object.assign({ boundingBox }, { start, count, active: true, boundingSphere: new THREE.Sphere(boundingBox.getCenter(new THREE.Vector3()), radius) }));
    }
  }

  #add({ position, normal, tone, index, models, ...added }: PackedKit): void {
    const [vertices, corners] = [this.#vertices, this.#corners];
    this.#makeRoom(vertices + added.vertices, corners + added.corners);
    const { position: spots, facing, tone: tones } = this.geometry.attributes as Record<string, THREE.BufferAttribute>;
    append(spots!, vertices * 4, position);
    append(facing!, vertices * 4, normal);
    append(tones!, vertices * 4, tone);
    append(this.geometry.index!, corners, index.map((corner) => corner + vertices));
    this.#vertices += added.vertices;
    this.#corners += added.corners;
    this.#list(models.map((model) => ({ ...model, start: model.start + corners })));
  }

  #makeRoom(vertices: number, corners: number): void {
    const { geometry } = this;
    if (vertices * 4 <= geometry.attributes.position!.array.length && corners <= geometry.index!.array.length) return;
    geometry.dispose();
    for (const [name, attribute] of Object.entries(geometry.attributes)) geometry.setAttribute(name, enlarge(attribute as THREE.BufferAttribute, vertices * 4 * LARGER));
    geometry.setIndex(enlarge(geometry.index!, corners * LARGER));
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
    Object.assign(this, { _geometryInfo: ranges, _geometryCount: Infinity, _geometryInitialized: true });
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

  distanceTo(instance: number, eye: THREE.Vector3): number {
    return local.center.fromArray(this.#spheres, instance * 4).distanceTo(eye);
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
