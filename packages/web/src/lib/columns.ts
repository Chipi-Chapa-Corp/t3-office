export type Numbers = Float32Array<ArrayBuffer> | Uint32Array<ArrayBuffer> | Uint16Array<ArrayBuffer> | Int16Array<ArrayBuffer> | Uint8Array<ArrayBuffer> | Int8Array<ArrayBuffer>;

const LANES = { 1: Uint8Array, 2: Uint16Array, 4: Uint32Array };

function lanesOf({ buffer, byteOffset, length, BYTES_PER_ELEMENT }: Numbers) {
  return new LANES[BYTES_PER_ELEMENT as keyof typeof LANES](buffer, byteOffset, length);
}

function emptyLike<T extends Numbers>({ constructor, length }: T): T {
  return new (constructor as new (length: number) => T)(length);
}

export function toColumns<T extends Numbers>(rows: T, width: number): T {
  const columns = emptyLike(rows);
  const [from, to] = [lanesOf(rows), lanesOf(columns)];
  let next = 0;
  for (let column = 0; column < width; column += 1) {
    let previous = 0;
    for (let at = column; at < from.length; at += width) {
      to[next] = from[at]! - previous;
      previous = from[at]!;
      next += 1;
    }
  }
  return columns;
}

export function toRows<T extends Numbers>(columns: T, width: number): T {
  const rows = emptyLike(columns);
  const [from, to] = [lanesOf(columns), lanesOf(rows)];
  let next = 0;
  for (let column = 0; column < width; column += 1) {
    let value = 0;
    for (let at = column; at < to.length; at += width) {
      value = (value + from[next]!) | 0;
      to[at] = value;
      next += 1;
    }
  }
  return rows;
}
