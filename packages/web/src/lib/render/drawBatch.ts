import * as THREE from "three";
import type { BatchRecipe } from "./batchMaterial.ts";
import { GeometryArena, type GeometryRange } from "./geometryArena.ts";
import type { SceneTables } from "./sceneTables.ts";
import { ViewVolume } from "./viewVolume.ts";

export const SHADOW_ONLY_LAYER = 1;
const RESORT_DISTANCE = 1.5;
const INDEX_BYTES = 4;

export interface BatchItem {
  readonly slot: number;
  readonly paint: number;
  readonly source: THREE.BufferGeometry;
  readonly range: GeometryRange;
  position: number;
}

export class DrawBatch extends THREE.Mesh<THREE.BufferGeometry, THREE.Material> {
  firstDraw = 0;
  drawCount = 0;
  starts = new Int32Array(0);
  counts = new Int32Array(0);
  readonly tables: SceneTables;
  readonly #arena: GeometryArena;
  readonly #view = new ViewVolume();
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
    this.#arena.settle();
    this.geometry = this.#arena.geometry;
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
    if (this.#view.follow(camera)) this.#isSelected = false;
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

  #isInside(slot: number): number {
    const { spheres, shown } = this.tables;
    return shown[slot] === 1 && this.#view.contains(spheres, slot) ? 1 : 0;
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
