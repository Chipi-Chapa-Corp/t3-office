import * as THREE from "three";
import type { GlState } from "./glState.ts";
import { INSTANCE_MATRIX_LOCATION, type SceneProgram } from "./program.ts";

type StoredAttribute = THREE.BufferAttribute | THREE.InterleavedBuffer;
type VertexSource = THREE.BufferAttribute | THREE.InterleavedBufferAttribute | null;

interface GpuBuffer {
  readonly handle: WebGLBuffer;
  readonly type: number;
  readonly storage: StoredAttribute;
  version: number;
}

interface VertexArray {
  readonly handle: WebGLVertexArrayObject;
  readonly sources: readonly VertexSource[];
  readonly buffers: readonly GpuBuffer[];
  readonly index: THREE.BufferAttribute | null;
  readonly indexType: number;
  generation: number;
}

const INSTANCE_ATTRIBUTES: ReadonlySet<string> = new Set(["instanceMatrix", "instanceColor"]);

function findSource(name: string, geometry: THREE.BufferGeometry, object: THREE.Object3D): VertexSource {
  if (name === "instanceMatrix") return (object as THREE.InstancedMesh).instanceMatrix;
  if (name === "instanceColor") return (object as THREE.InstancedMesh).instanceColor;
  return (geometry.attributes[name] as VertexSource | undefined) ?? null;
}

function storageOf(source: THREE.BufferAttribute | THREE.InterleavedBufferAttribute): StoredAttribute {
  return source instanceof THREE.InterleavedBufferAttribute ? source.data : source;
}

export class GeometryStore {
  readonly #state: GlState;
  readonly #buffers = new Map<StoredAttribute, GpuBuffer>();
  readonly #arrays = new Map<THREE.BufferGeometry, Map<string, VertexArray>>();
  readonly #instanced = new Map<THREE.InstancedMesh, () => void>();
  #generation = 0;

  constructor(state: GlState) {
    this.#state = state;
  }

  bind(geometry: THREE.BufferGeometry, object: THREE.Object3D, program: SceneProgram): number {
    const isInstanced = object instanceof THREE.InstancedMesh;
    const key = isInstanced ? `${object.id}|${program.layoutKey}` : program.layoutKey;
    let arrays = this.#arrays.get(geometry);
    if (!arrays) {
      arrays = new Map();
      this.#arrays.set(geometry, arrays);
      geometry.addEventListener("dispose", this.#onGeometryDispose);
    }
    if (isInstanced && !this.#instanced.has(object)) this.#watchInstances(object);
    let array = arrays.get(key);
    if (array && !this.#isCurrent(array, geometry, object, program)) {
      this.#deleteArray(array);
      array = undefined;
    }
    if (!array) {
      array = this.#build(geometry, object, program);
      arrays.set(key, array);
    }
    for (const buffer of array.buffers) {
      if (buffer.version !== buffer.storage.version) this.#refresh(buffer);
    }
    this.#state.bindVertexArray(array.handle);
    return array.indexType;
  }

  dispose(): void {
    for (const geometry of [...this.#arrays.keys()]) this.#releaseGeometry(geometry);
    for (const stop of [...this.#instanced.values()]) stop();
  }

  #isCurrent(array: VertexArray, geometry: THREE.BufferGeometry, object: THREE.Object3D, program: SceneProgram): boolean {
    if (array.index !== geometry.index) return false;
    const { attributes } = program;
    if (attributes.length !== array.sources.length) return false;
    for (let i = 0; i < attributes.length; i += 1) {
      if (array.sources[i] !== findSource(attributes[i]!.name, geometry, object)) return false;
    }
    if (array.generation === this.#generation) return true;
    if (array.buffers.some((buffer) => this.#buffers.get(buffer.storage) !== buffer)) return false;
    array.generation = this.#generation;
    return true;
  }

  #build(geometry: THREE.BufferGeometry, object: THREE.Object3D, program: SceneProgram): VertexArray {
    const { gl } = this.#state;
    const handle = gl.createVertexArray();
    this.#state.bindVertexArray(handle);
    const sources = program.attributes.map(({ name }) => findSource(name, geometry, object));
    const buffers = new Set<GpuBuffer>();
    program.attributes.forEach(({ name, location }, index) => {
      const source = sources[index]!;
      if (source === null) return;
      const buffer = this.#bufferOf(storageOf(source), gl.ARRAY_BUFFER);
      buffers.add(buffer);
      this.#pointAt(source, buffer.type, name, location);
    });
    const index = geometry.index && this.#bufferOf(geometry.index, gl.ELEMENT_ARRAY_BUFFER);
    if (index) buffers.add(index);
    return {
      handle,
      sources,
      buffers: [...buffers],
      index: geometry.index,
      indexType: index ? index.type : 0,
      generation: this.#generation,
    };
  }

  #pointAt(source: NonNullable<VertexSource>, type: number, name: string, location: number): void {
    const { gl } = this.#state;
    const storage = storageOf(source);
    const bytes = storage.array.BYTES_PER_ELEMENT;
    if (name === "instanceMatrix") {
      for (let column = 0; column < 4; column += 1) {
        gl.enableVertexAttribArray(INSTANCE_MATRIX_LOCATION + column);
        gl.vertexAttribPointer(INSTANCE_MATRIX_LOCATION + column, 4, type, false, 16 * bytes, column * 4 * bytes);
        gl.vertexAttribDivisor(INSTANCE_MATRIX_LOCATION + column, 1);
      }
      return;
    }
    const isInterleaved = source instanceof THREE.InterleavedBufferAttribute;
    const stride = isInterleaved ? source.data.stride * bytes : 0;
    gl.enableVertexAttribArray(location);
    gl.vertexAttribPointer(location, source.itemSize, type, source.normalized, stride, isInterleaved ? source.offset * bytes : 0);
    if (storage instanceof THREE.InstancedBufferAttribute || storage instanceof THREE.InstancedInterleavedBuffer) {
      gl.vertexAttribDivisor(location, storage.meshPerAttribute);
    }
  }

  #bufferOf(storage: StoredAttribute, target: number): GpuBuffer {
    const { gl } = this.#state;
    let buffer = this.#buffers.get(storage);
    if (buffer) {
      gl.bindBuffer(target, buffer.handle);
      return buffer;
    }
    const { array, version, usage, updateRanges } = storage;
    buffer = { handle: gl.createBuffer(), type: elementType(gl, array), storage, version };
    gl.bindBuffer(target, buffer.handle);
    if (updateRanges.length === 0) gl.bufferData(target, array, usage);
    else {
      gl.bufferData(target, array.byteLength, usage);
      const start = Math.min(...updateRanges.map((range) => range.start));
      const end = Math.max(...updateRanges.map((range) => range.start + range.count));
      gl.bufferSubData(target, start * array.BYTES_PER_ELEMENT, array, start, end - start);
    }
    storage.clearUpdateRanges();
    this.#buffers.set(storage, buffer);
    return buffer;
  }

  #refresh(buffer: GpuBuffer): void {
    const { gl } = this.#state;
    const { array, updateRanges, version } = buffer.storage;
    gl.bindBuffer(gl.COPY_WRITE_BUFFER, buffer.handle);
    if (updateRanges.length === 0) gl.bufferSubData(gl.COPY_WRITE_BUFFER, 0, array);
    for (const { start, count } of updateRanges) {
      gl.bufferSubData(gl.COPY_WRITE_BUFFER, start * array.BYTES_PER_ELEMENT, array, start, count);
    }
    buffer.storage.clearUpdateRanges();
    buffer.version = version;
  }

  readonly #onGeometryDispose = ({ target }: { target: THREE.BufferGeometry }): void => {
    this.#releaseGeometry(target);
  };

  #releaseGeometry(geometry: THREE.BufferGeometry): void {
    geometry.removeEventListener("dispose", this.#onGeometryDispose);
    for (const [name, source] of Object.entries(geometry.attributes)) {
      if (!INSTANCE_ATTRIBUTES.has(name)) this.#releaseBuffer(storageOf(source as NonNullable<VertexSource>));
    }
    if (geometry.index) this.#releaseBuffer(geometry.index);
    for (const array of this.#arrays.get(geometry)!.values()) this.#deleteArray(array);
    this.#arrays.delete(geometry);
  }

  #releaseBuffer(storage: StoredAttribute): void {
    const buffer = this.#buffers.get(storage);
    if (!buffer) return;
    this.#generation += 1;
    this.#buffers.delete(storage);
    this.#state.gl.deleteBuffer(buffer.handle);
  }

  #deleteArray({ handle }: VertexArray): void {
    this.#state.forgetVertexArray(handle);
    this.#state.gl.deleteVertexArray(handle);
  }

  #releaseArraysOf({ id, geometry }: THREE.InstancedMesh): void {
    const arrays = this.#arrays.get(geometry) ?? new Map<string, VertexArray>();
    for (const [key, array] of arrays) {
      if (!key.startsWith(`${id}|`)) continue;
      this.#deleteArray(array);
      arrays.delete(key);
    }
  }

  #watchInstances(mesh: THREE.InstancedMesh): void {
    const stop = () => {
      mesh.removeEventListener("dispose", stop);
      this.#instanced.delete(mesh);
      this.#releaseArraysOf(mesh);
      this.#releaseBuffer(mesh.instanceMatrix);
      if (mesh.instanceColor) this.#releaseBuffer(mesh.instanceColor);
    };
    mesh.addEventListener("dispose", stop);
    this.#instanced.set(mesh, stop);
  }
}

function elementType(gl: WebGL2RenderingContext, array: ArrayBufferView): number {
  if (array instanceof Float32Array) return gl.FLOAT;
  if (array instanceof Uint32Array) return gl.UNSIGNED_INT;
  if (array instanceof Uint16Array) return gl.UNSIGNED_SHORT;
  if (array instanceof Uint8Array || array instanceof Uint8ClampedArray) return gl.UNSIGNED_BYTE;
  if (array instanceof Int8Array) return gl.BYTE;
  if (array instanceof Int16Array) return gl.SHORT;
  if (array instanceof Int32Array) return gl.INT;
  throw new Error("Unsupported attribute array");
}
