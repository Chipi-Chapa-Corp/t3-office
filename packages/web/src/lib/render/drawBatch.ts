import * as THREE from "three";
import type { BatchRecipe } from "./batchMaterial.ts";
import { GeometryArena, type GeometryRange } from "./geometryArena.ts";
import type { SceneTables } from "./sceneTables.ts";

export const SHADOW_ONLY_LAYER = 1;
const PLANES = 6;
const RESORT_DISTANCE = 1.5;
const INDEX_BYTES = 4;

export interface BatchItem {
  readonly slot: number;
  readonly paint: number;
  readonly source: THREE.BufferGeometry;
  readonly range: GeometryRange;
  position: number;
}

const viewProjection = new THREE.Matrix4();

export class DrawBatch extends THREE.Mesh<THREE.BufferGeometry, THREE.Material> {
  firstDraw = 0;
  drawCount = 0;
  starts = new Int32Array(0);
  counts = new Int32Array(0);
  readonly tables: SceneTables;
  readonly #arena: GeometryArena;
  readonly #planes = new Float64Array(PLANES * 4);
  readonly #seenBy = new Float64Array(16).fill(Number.NaN);
  readonly #sortedAt = new THREE.Vector3(Infinity, Infinity, Infinity);
  readonly #moved: BatchItem[] = [];
  #items: BatchItem[] = [];
  #slots = new Uint32Array(0);
  #isPacked = false;
  #isSelected = false;
  #inside = new Uint8Array(0);

  constructor(recipe: BatchRecipe, tables: SceneTables) {
    const arena = new GeometryArena(recipe.attributes);
    super(arena.geometry, recipe.createMaterial(tables));
    this.tables = tables;
    this.#arena = arena;
    this.name = `batch:${recipe.key}`;
    this.castShadow = recipe.castsShadow;
    this.renderOrder = recipe.renderOrder;
    this.receiveShadow = true;
    if (recipe.castsShadow) this.layers.set(SHADOW_ONLY_LAYER);
    this.frustumCulled = false;
    this.matrixAutoUpdate = false;
  }

  get itemCount(): number {
    return this.#items.length;
  }

  get capacity(): number {
    return this.#slots.length;
  }

  insert(source: THREE.BufferGeometry, slot: number, paint: number): BatchItem {
    const range = this.#arena.acquire(source);
    this.geometry = this.#arena.geometry;
    const item: BatchItem = { slot, paint, source, range, position: this.#items.length };
    this.#items.push(item);
    this.#sortedAt.x = Infinity;
    this.#isPacked = false;
    return item;
  }

  drop(item: BatchItem): void {
    this.#arena.release(item.source);
    const last = this.#items.pop()!;
    if (last !== item) {
      this.#items[item.position] = last;
      last.position = item.position;
    }
    this.#sortedAt.x = Infinity;
    this.#isPacked = false;
  }

  onShow(): void {
    this.#isSelected = false;
  }

  onMove(item: BatchItem): void {
    if (!this.#isSelected) return;
    this.#moved.push(item);
    if (this.#moved.length > this.#items.length) this.#isSelected = false;
  }

  reserve(): void {
    const length = this.#items.length;
    if (length <= this.#slots.length) return;
    const capacity = Math.max(16, this.#slots.length * 2, length);
    this.#slots = new Uint32Array(capacity);
    this.#inside = new Uint8Array(capacity);
    this.starts = new Int32Array(capacity);
    this.counts = new Int32Array(capacity);
    this.#isPacked = false;
  }

  drawFrom(firstDraw: number): void {
    if (this.firstDraw === firstDraw) return;
    this.firstDraw = firstDraw;
    this.#isSelected = false;
  }

  prepare(camera: THREE.Camera): boolean {
    if (this.castShadow) return true;
    this.#sortByDistance(camera);
    this.select(camera);
    return this.drawCount > 0;
  }

  select(camera: THREE.Camera): void {
    if (!this.#isPacked) this.#pack();
    const seen = viewProjection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).elements;
    const seenBy = this.#seenBy;
    for (let i = 0; i < 16; i += 1) {
      if (seenBy[i] === seen[i]) continue;
      seenBy.set(seen);
      this.#placePlanes(seen);
      this.#isSelected = false;
      break;
    }
    if (this.#isSelected && !this.#hasCrossedEdge()) return;
    this.#isSelected = true;
    this.#moved.length = 0;
    this.#listInside();
  }

  override dispose(): void {
    this.#arena.dispose();
    this.material.dispose();
  }

  #sortByDistance(camera: THREE.Camera): void {
    const eye = camera.matrixWorld.elements;
    const x = eye[12]!;
    const y = eye[13]!;
    const z = eye[14]!;
    if (Math.hypot(this.#sortedAt.x - x, this.#sortedAt.y - y, this.#sortedAt.z - z) < RESORT_DISTANCE) return;
    this.#sortedAt.set(x, y, z);
    const { spheres } = this.tables;
    const distances = new Float32Array(this.#items.length);
    this.#items.forEach(({ slot }, index) => {
      distances[index] =
        (spheres[slot * 4]! - x) ** 2 + (spheres[slot * 4 + 1]! - y) ** 2 + (spheres[slot * 4 + 2]! - z) ** 2;
    });
    this.#items.sort((a, b) => distances[a.position]! - distances[b.position]!);
    this.#items.forEach((item, position) => (item.position = position));
    this.#isPacked = false;
  }

  #pack(): void {
    this.#isPacked = true;
    this.#isSelected = false;
    this.#items.forEach(({ slot }, position) => (this.#slots[position] = slot));
  }

  #placePlanes(m: readonly number[]): void {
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
  }

  #isInside(slot: number): number {
    const { spheres, shown } = this.tables;
    if (shown[slot] === 0) return 0;
    const planes = this.#planes;
    const at = slot * 4;
    const x = spheres[at]!;
    const y = spheres[at + 1]!;
    const z = spheres[at + 2]!;
    const reach = -spheres[at + 3]!;
    return planes[0]! * x + planes[1]! * y + planes[2]! * z + planes[3]! < reach ||
      planes[4]! * x + planes[5]! * y + planes[6]! * z + planes[7]! < reach ||
      planes[8]! * x + planes[9]! * y + planes[10]! * z + planes[11]! < reach ||
      planes[12]! * x + planes[13]! * y + planes[14]! * z + planes[15]! < reach ||
      planes[16]! * x + planes[17]! * y + planes[18]! * z + planes[19]! < reach ||
      planes[20]! * x + planes[21]! * y + planes[22]! * z + planes[23]! < reach
      ? 0
      : 1;
  }

  #hasCrossedEdge(): boolean {
    for (const { slot, position } of this.#moved) {
      if (this.#inside[position] !== this.#isInside(slot)) return true;
    }
    this.#moved.length = 0;
    return false;
  }

  #listInside(): void {
    const { draws } = this.tables;
    const { data } = draws;
    const { starts, counts } = this;
    const items = this.#items;
    const slots = this.#slots;
    const inside = this.#inside;
    let count = 0;
    for (let position = 0; position < items.length; position += 1) {
      const slot = slots[position]!;
      inside[position] = this.#isInside(slot);
      if (inside[position] === 0) continue;
      const { range, paint } = items[position]!;
      starts[count] = range.indexStart * INDEX_BYTES;
      counts[count] = range.indexCount;
      const at = (this.firstDraw + count) * 2;
      if (data[at] !== slot || data[at + 1] !== paint) {
        data[at] = slot;
        data[at + 1] = paint;
        draws.touch(at);
      }
      count += 1;
    }
    this.drawCount = count;
  }
}
