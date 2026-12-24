export class Reader {
  readonly #view: DataView;
  readonly #data: Uint8Array;
  #at = 0;

  constructor(data: Uint8Array) {
    this.#data = data;
    this.#view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  }

  seek(at: number): void {
    this.#at = at;
  }

  u32(): number {
    this.#at += 4;
    return this.#view.getUint32(this.#at - 4, true);
  }

  i32(): number {
    this.#at += 4;
    return this.#view.getInt32(this.#at - 4, true);
  }

  f32(): number {
    this.#at += 4;
    return this.#view.getFloat32(this.#at - 4, true);
  }

  f64(): number {
    this.#at += 8;
    return this.#view.getFloat64(this.#at - 8, true);
  }

  ints(count: number): Int32Array {
    return Int32Array.from({ length: count }, () => this.i32());
  }

  floats(count: number): Float32Array {
    return Float32Array.from({ length: count }, () => this.f32());
  }

  value(): Float32Array | Int32Array {
    return this.u32() === 1 ? this.floats(this.u32()) : this.ints(this.u32());
  }

  list<T>(read: () => T): T[] {
    return Array.from({ length: this.u32() }, read);
  }

  bytes(): Uint8Array {
    const length = this.u32();
    const bytes = this.#data.subarray(this.#at, this.#at + length);
    this.#at += (length + 3) & ~3;
    return bytes;
  }

  text(): string {
    return new TextDecoder().decode(this.bytes());
  }
}
