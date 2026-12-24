import * as THREE from "three";

export class RowTexture extends THREE.DataTexture {
  readonly dirtyRows: Uint8Array;
  hasDirtyRows = false;

  constructor(
    readonly data: Float32Array<ArrayBuffer> | Uint32Array<ArrayBuffer>,
    readonly rowLength: number,
    width: number,
    height: number,
  ) {
    const isFloat = data instanceof Float32Array;
    super(
      data,
      width,
      height,
      isFloat ? THREE.RGBAFormat : THREE.RGIntegerFormat,
      isFloat ? THREE.FloatType : THREE.UnsignedIntType,
    );
    this.dirtyRows = new Uint8Array(height);
    this.needsUpdate = true;
  }

  touch(row: number): void {
    this.dirtyRows[row] = 1;
    this.hasDirtyRows = true;
  }
}

export class RowTable<T extends Float32Array<ArrayBuffer> | Uint32Array<ArrayBuffer>> {
  readonly uniform: { value: RowTexture };
  data: T;
  readonly #create: (length: number) => T;
  readonly #width: number;
  readonly #rowLength: number;

  constructor(create: (length: number) => T, width: number, rowLength: number) {
    this.#create = create;
    this.#width = width;
    this.#rowLength = rowLength;
    this.data = create(rowLength);
    this.uniform = { value: new RowTexture(this.data, rowLength, width, 1) };
  }

  get length(): number {
    return this.data.length;
  }

  touch(index: number): void {
    this.uniform.value.touch(Math.floor(index / this.#rowLength));
  }

  reserve(length: number): boolean {
    if (length <= this.data.length) return false;
    const previous = this.data;
    const rows = Math.max((previous.length / this.#rowLength) * 2, Math.ceil(length / this.#rowLength));
    this.data = this.#create(rows * this.#rowLength);
    this.data.set(previous);
    this.uniform.value.dispose();
    this.uniform.value = new RowTexture(this.data, this.#rowLength, this.#width, rows);
    return true;
  }

  dispose(): void {
    this.uniform.value.dispose();
  }
}
