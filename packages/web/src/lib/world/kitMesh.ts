import * as THREE from "three";
import { ViewVolume } from "../render/viewVolume.ts";
import { NEAR_SUFFIX, type PackedGood, type PackedKit, type PackedModel, shelfOf, TO_UNIT } from "./kitFormat.ts";

type DrawRange = Pick<PackedGood, "start" | "count">;

const SPARE_PIECES = 32;

const local = new THREE.Sphere();
const place = new THREE.Matrix4();

const WITHIN_SIGHT = 90;
const WITHIN_REACH = 25;
const AT_ONCE = 12;
const LARGER = 1.5;
const STRIDE = 0.8;
export const NOTHING_ID = 0;
const NOTHING: PackedModel = { name: "", start: 0, count: 0, low: [0, 0, 0], high: [0, 0, 0], radius: 0 };

type Carve = (names: readonly string[]) => Promise<PackedKit>;

export interface Customer {
  readonly isServed: boolean;
  wishesFrom(eye: THREE.Vector3): Iterable<readonly [asset: string, distance: number]>;
  fill(): void;
}

export interface Sketched {
  sharpen(eye: THREE.Vector3): void;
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
  readonly #goods = new Map<string, PackedGood[]>();
  readonly #customers = new Set<Customer>();
  readonly #sketched = new Set<Sketched>();
  readonly #sharpenedFrom = new THREE.Vector3(Infinity, 0, 0);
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

  sharpenWithin(sketched: Sketched): void {
    this.#sketched.add(sketched);
    this.#sharpenedFrom.setX(Infinity);
  }

  leaveBlurred(sketched: Sketched): void {
    this.#sketched.delete(sketched);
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
      this.#sharpenedFrom.setX(Infinity);
    }
    if (eye.distanceTo(this.#sharpenedFrom) > STRIDE) {
      this.#sharpenedFrom.copy(eye);
      for (const sketched of this.#sketched) sketched.sharpen(eye);
    }
    if (!this.#isCarving) this.#order(eye);
    return goods !== null;
  }

  get names(): readonly string[] {
    return [...this.#ids.keys()];
  }

  idOf(name: string): number | undefined {
    return this.#ids.get(name);
  }

  idsOf(isWanted: (name: string) => boolean): ReadonlySet<number> {
    return new Set([...this.#ids].flatMap(([name, id]) => (isWanted(name) ? [id] : [])));
  }

  goodsOf(name: string): readonly PackedGood[] {
    return this.#goods.get(name) ?? [];
  }

  colorOf(name: string): number {
    const [tone, corners] = [this.geometry.getAttribute("tone").array, this.geometry.getIndex()!.array];
    const first = corners[this.modelOf(name).start]! * 4;
    return (tone[first]! << 16) | (tone[first + 1]! << 8) | tone[first + 2]!;
  }

  modelOf(name: string): PackedModel {
    return this.#models[this.#ids.get(name)!]!;
  }

  trianglesOf(name: string): Float32Array {
    const { start, count } = this.modelOf(name);
    const [spots, index] = [this.geometry.attributes.position!.array, this.geometry.index!.array];
    const corners = new Float32Array(count * 3);
    for (let i = 0; i < corners.length; i += 1) corners[i] = spots[index[start + Math.floor(i / 3)]! * 4 + (i % 3)]! / TO_UNIT;
    return corners;
  }

  #order(eye: THREE.Vector3): void {
    const nearest = new Map<string, number>();
    for (const customer of this.#customers) {
      for (const [asset, distance] of customer.wishesFrom(eye)) if (distance < (nearest.get(asset) ?? WITHIN_SIGHT)) nearest.set(asset, distance);
    }
    const missing = [...nearest].filter(([asset]) => !asset.includes(NEAR_SUFFIX));
    const wanted = (missing.length > 0 ? missing : [...nearest]).toSorted(([, a], [, b]) => a - b).slice(0, AT_ONCE);
    this.#isShort = missing.some(([, distance]) => distance < WITHIN_REACH);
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
      const { name, start, count, low, high, radius, good } = model;
      const boundingBox = new THREE.Box3(new THREE.Vector3(...low), new THREE.Vector3(...high));
      this.#ids.set(name, this.ranges.length);
      this.#models.push(model);
      if (good) this.#goods.set(shelfOf(name), [...this.goodsOf(shelfOf(name)), good]);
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
  declare readonly _matricesTexture: THREE.DataTexture;
  declare readonly _colorsTexture: THREE.DataTexture | null;
  declare _multiDrawCount: number;
  readonly #view = new ViewVolume();
  readonly #spheres: Float32Array;
  readonly #starts: Int32Array;
  readonly #counts: Int32Array;
  readonly #shown: Uint8Array;
  readonly #broken = new Map<number, readonly DrawRange[]>();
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

  gapTo(instance: number, eye: THREE.Vector3): number {
    return this.distanceTo(instance, eye) - this.#spheres[instance * 4 + 3]!;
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

  leaveOut(instance: number, gaps: readonly DrawRange[]): void {
    const { start, count } = this.getGeometryRangeAt(this.getGeometryIdAt(instance))!;
    const ends = [...gaps, { start: count, count: 0 }].sort((a, b) => a.start - b.start);
    const [first = NOTHING, ...rest] = ends.flatMap((end, i) => {
      const from = i === 0 ? 0 : ends[i - 1]!.start + ends[i - 1]!.count;
      return end.start > from ? [{ start: start + from, count: end.start - from }] : [];
    });
    this.#draw(instance, first);
    if (rest.length > 0) this.#broken.set(instance, rest);
    this.#makeRoom();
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
    this.#draw(instance, this.getGeometryRangeAt(geometry)!);
  }

  #draw(instance: number, { start, count }: DrawRange): void {
    this.#starts[instance] = start * this.geometry.index!.array.BYTES_PER_ELEMENT;
    this.#counts[instance] = count;
    this.#broken.delete(instance);
    this.#isStale = true;
  }

  #makeRoom(): void {
    const pieces = [...this.#broken.values()].reduce((sum, { length }) => sum + length, this.#shown.length);
    if (pieces <= this.maxInstanceCount) return;
    this.setInstanceCount(pieces + SPARE_PIECES);
    for (const texture of [this._indirectTexture, this._matricesTexture, this._colorsTexture]) if (texture) texture.needsUpdate = true;
  }

  #select(camera: THREE.Camera): void {
    if (!this.#view.follow(camera) && !this.#isStale) return;
    this.#isStale = false;
    const { _multiDrawStarts: starts, _multiDrawCounts: counts, _indirectTexture: drawn } = this;
    const instances = drawn.image.data as Uint32Array;
    const shown = this.#shown;
    let length = 0;
    const draw = (instance: number, start: number, count: number): void => {
      starts[length] = start;
      counts[length] = count;
      if (instances[length] !== instance) {
        instances[length] = instance;
        drawn.needsUpdate = true;
      }
      length += 1;
    };
    const isDrawn = (instance: number): boolean => shown[instance] !== 0 && this.#view.contains(this.#spheres, instance);
    for (let turn = 0; turn < shown.length; turn += 1) {
      const instance = this.#order[turn]!;
      if (isDrawn(instance)) draw(instance, this.#starts[instance]!, this.#counts[instance]!);
    }
    const bytes = this.geometry.index!.array.BYTES_PER_ELEMENT;
    for (const [instance, pieces] of this.#broken) if (isDrawn(instance)) for (const { start, count } of pieces) draw(instance, start * bytes, count);
    this._multiDrawCount = length;
  }
}
