import * as THREE from "three";

export interface GeometryRange {
  vertexStart: number;
  readonly vertexCount: number;
  indexStart: number;
  readonly indexCount: number;
  readonly center: THREE.Vector3;
  readonly radius: number;
  users: number;
}

const FIRST_VERTICES = 8192;
const FIRST_INDICES = 16384;
const GROWTH = 2;

export type ArenaAttributes = Readonly<Record<string, number>>;

export class GeometryArena {
  geometry = new THREE.BufferGeometry();
  readonly #itemSizes: ArenaAttributes;
  readonly #ranges = new Map<THREE.BufferGeometry, GeometryRange>();
  #vertexCapacity = 0;
  #indexCapacity = 0;
  #vertexEnd = 0;
  #indexEnd = 0;

  constructor(itemSizes: ArenaAttributes) {
    this.#itemSizes = itemSizes;
  }

  acquire(source: THREE.BufferGeometry): GeometryRange {
    const existing = this.#ranges.get(source);
    if (existing) {
      existing.users += 1;
      return existing;
    }
    const position = source.getAttribute("position");
    const vertexCount = position.count;
    const indexCount = source.index ? source.index.count : vertexCount;
    this.#reserve(vertexCount, indexCount);
    if (source.boundingSphere === null) source.computeBoundingSphere();
    const sphere = source.boundingSphere!;
    const range: GeometryRange = {
      vertexStart: this.#vertexEnd,
      vertexCount,
      indexStart: this.#indexEnd,
      indexCount,
      center: sphere.center.clone(),
      radius: sphere.radius,
      users: 1,
    };
    this.#vertexEnd += vertexCount;
    this.#indexEnd += indexCount;
    this.#ranges.set(source, range);
    this.#write(source, range);
    return range;
  }

  release(source: THREE.BufferGeometry): void {
    const range = this.#ranges.get(source)!;
    range.users -= 1;
    if (range.users === 0) this.#ranges.delete(source);
  }

  dispose(): void {
    this.geometry.dispose();
    this.#ranges.clear();
  }

  #reserve(vertices: number, indices: number): void {
    if (this.#vertexEnd + vertices <= this.#vertexCapacity && this.#indexEnd + indices <= this.#indexCapacity) return;
    let liveVertices = vertices;
    let liveIndices = indices;
    for (const range of this.#ranges.values()) {
      liveVertices += range.vertexCount;
      liveIndices += range.indexCount;
    }
    this.#vertexCapacity = Math.max(FIRST_VERTICES, liveVertices * GROWTH);
    this.#indexCapacity = Math.max(FIRST_INDICES, liveIndices * GROWTH);
    const previous = this.geometry;
    const next = new THREE.BufferGeometry();
    for (const [name, itemSize] of Object.entries(this.#itemSizes)) {
      next.setAttribute(name, new THREE.BufferAttribute(new Float32Array(this.#vertexCapacity * itemSize), itemSize));
    }
    next.setIndex(new THREE.BufferAttribute(new Uint32Array(this.#indexCapacity), 1));
    this.#vertexEnd = 0;
    this.#indexEnd = 0;
    for (const range of this.#ranges.values()) {
      const vertexShift = this.#vertexEnd - range.vertexStart;
      for (const [name, itemSize] of Object.entries(this.#itemSizes)) {
        const start = range.vertexStart * itemSize;
        next.getAttribute(name).array.set(
          previous.getAttribute(name).array.subarray(start, start + range.vertexCount * itemSize),
          this.#vertexEnd * itemSize,
        );
      }
      const source = previous.index!.array;
      const target = next.index!.array;
      for (let i = 0; i < range.indexCount; i += 1) {
        target[this.#indexEnd + i] = source[range.indexStart + i]! + vertexShift;
      }
      range.vertexStart = this.#vertexEnd;
      range.indexStart = this.#indexEnd;
      this.#vertexEnd += range.vertexCount;
      this.#indexEnd += range.indexCount;
    }
    for (const [name, itemSize] of Object.entries(this.#itemSizes)) {
      (next.getAttribute(name) as THREE.BufferAttribute).addUpdateRange(0, this.#vertexEnd * itemSize);
    }
    next.index!.addUpdateRange(0, this.#indexEnd);
    previous.dispose();
    this.geometry = next;
  }

  #write(source: THREE.BufferGeometry, range: GeometryRange): void {
    for (const [name, itemSize] of Object.entries(this.#itemSizes)) {
      const to = this.geometry.getAttribute(name) as THREE.BufferAttribute;
      const start = range.vertexStart * itemSize;
      to.addUpdateRange(start, range.vertexCount * itemSize);
      to.needsUpdate = true;
      if (!source.hasAttribute(name)) {
        to.array.fill(1, start, start + range.vertexCount * itemSize);
        continue;
      }
      const from = source.getAttribute(name);
      if (from instanceof THREE.BufferAttribute && from.array instanceof Float32Array && from.itemSize === itemSize) {
        to.array.set(from.array.subarray(0, range.vertexCount * itemSize), start);
        continue;
      }
      for (let vertex = 0; vertex < range.vertexCount; vertex += 1) {
        for (let component = 0; component < itemSize; component += 1) {
          to.array[start + vertex * itemSize + component] = from.getComponent(vertex, component);
        }
      }
    }
    const index = this.geometry.index!;
    for (let i = 0; i < range.indexCount; i += 1) {
      index.array[range.indexStart + i] = range.vertexStart + (source.index ? source.index.getX(i) : i);
    }
    index.addUpdateRange(range.indexStart, range.indexCount);
    index.needsUpdate = true;
  }
}
