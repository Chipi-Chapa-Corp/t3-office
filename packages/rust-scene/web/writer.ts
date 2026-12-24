export class Writer {
  #data = new Uint8Array(1 << 24);
  #view = new DataView(this.#data.buffer);
  #at = 0;

  u32(...values: number[]): void {
    this.#reserve(values.length * 4);
    for (const value of values) {
      this.#view.setUint32(this.#at, value, true);
      this.#at += 4;
    }
  }

  i32(...values: number[]): void {
    this.u32(...values.map((value) => value >>> 0));
  }

  f32(...values: number[]): void {
    this.#reserve(values.length * 4);
    for (const value of values) {
      this.#view.setFloat32(this.#at, value, true);
      this.#at += 4;
    }
  }

  f64(...values: number[]): void {
    this.#reserve(values.length * 8);
    for (const value of values) {
      this.#view.setFloat64(this.#at, value, true);
      this.#at += 8;
    }
  }

  bytes(bytes: Uint8Array): void {
    this.u32(bytes.length);
    this.#reserve(bytes.length + 4);
    this.#data.set(bytes, this.#at);
    this.#at += (bytes.length + 3) & ~3;
  }

  text(text: string): void {
    this.bytes(new TextEncoder().encode(text));
  }

  get length(): number {
    return this.#at;
  }

  finish(): Uint8Array {
    return this.#data.slice(0, this.#at);
  }

  #reserve(bytes: number): void {
    if (this.#at + bytes <= this.#data.length) return;
    const grown = new Uint8Array(Math.max(this.#data.length * 2, this.#at + bytes));
    grown.set(this.#data);
    this.#data = grown;
    this.#view = new DataView(grown.buffer);
  }
}
