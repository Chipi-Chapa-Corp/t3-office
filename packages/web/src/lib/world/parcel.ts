const ARRAYS = { Int8Array, Uint8Array, Uint8ClampedArray, Int16Array, Uint16Array, Uint32Array, Float32Array, Float64Array } as const;
const ALIGNMENT = 8;

type ArrayKind = keyof typeof ARRAYS;
type Packed = InstanceType<(typeof ARRAYS)[ArrayKind]>;
type Path = readonly [string, ...string[]];
type Branch = { [key: string]: unknown };

interface Found {
  readonly path: Path;
  readonly array: Packed;
}

interface Stowed {
  readonly path: Path;
  readonly kind: ArrayKind;
  readonly offset: number;
  readonly length: number;
}

interface Label extends Branch {
  readonly stowed: readonly Stowed[];
}

declare const contents: unique symbol;

export interface Parcel<T> extends ArrayBuffer {
  readonly [contents]?: T;
}

function aligned(size: number): number {
  return Math.ceil(size / ALIGNMENT) * ALIGNMENT;
}

function findArrays(part: unknown, path: Path): Found[] {
  if (ArrayBuffer.isView(part)) return [{ path, array: part as Packed }];
  if (typeof part !== "object" || part === null) return [];
  return Object.entries(part).flatMap(([key, inner]) => (typeof inner === "object" ? findArrays(inner, [...path, key]) : []));
}

export function wrapParcel<T>(goods: T): Parcel<T> {
  const arrays = findArrays(goods, ["goods"]);
  let size = 0;
  const stowed = arrays.map(({ path, array }): Stowed => {
    const offset = size;
    size += aligned(array.byteLength);
    return { path, kind: array.constructor.name as ArrayKind, offset, length: array.length };
  });
  const label = new TextEncoder().encode(JSON.stringify({ stowed, goods }, (_key, part: unknown) => (ArrayBuffer.isView(part) ? null : part)));
  const start = ALIGNMENT + aligned(label.length);
  const bytes = new Uint8Array(start + size);
  new Uint32Array(bytes.buffer, 0, 1)[0] = label.length;
  bytes.set(label, ALIGNMENT);
  arrays.forEach(({ array }, i) => bytes.set(new Uint8Array(array.buffer, array.byteOffset, array.byteLength), start + stowed[i]!.offset));
  return bytes.buffer;
}

export function openParcel<T>(parcel: Parcel<T>): T {
  const labelSize = new Uint32Array(parcel, 0, 1)[0]!;
  const start = ALIGNMENT + aligned(labelSize);
  const label = JSON.parse(new TextDecoder().decode(new Uint8Array(parcel, ALIGNMENT, labelSize))) as Label;
  for (const { path, kind, offset, length } of label.stowed) {
    const holder = path.slice(0, -1).reduce((branch, key) => branch[key] as Branch, label as Branch);
    holder[path.at(-1)!] = new ARRAYS[kind](parcel, start + offset, length);
  }
  return label.goods as T;
}
