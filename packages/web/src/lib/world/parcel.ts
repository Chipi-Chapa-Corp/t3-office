const ARRAYS = { Int8Array, Uint8Array, Int16Array, Uint16Array, Uint32Array, Float64Array } as const;
const ALIGNMENT = 8;

type ArrayKind = keyof typeof ARRAYS;
type Stowed = readonly [kind: ArrayKind, offset: number, length: number];

declare const contents: unique symbol;

export interface Parcel<T> extends ArrayBuffer {
  readonly [contents]?: T;
}

function aligned(size: number): number {
  return Math.ceil(size / ALIGNMENT) * ALIGNMENT;
}

export function wrapParcel<T>(value: T): Parcel<T> {
  const arrays: { readonly from: Uint8Array; readonly offset: number }[] = [];
  let size = 0;
  const label = new TextEncoder().encode(
    JSON.stringify(value, (_key, part: unknown) => {
      if (!ArrayBuffer.isView(part)) return part;
      const array = part as InstanceType<(typeof ARRAYS)[ArrayKind]>;
      const stowed: Stowed = [array.constructor.name as ArrayKind, size, array.length];
      arrays.push({ from: new Uint8Array(array.buffer, array.byteOffset, array.byteLength), offset: size });
      size += aligned(array.byteLength);
      return { stowed };
    }),
  );
  const start = ALIGNMENT + aligned(label.length);
  const bytes = new Uint8Array(start + size);
  new Uint32Array(bytes.buffer, 0, 1)[0] = label.length;
  bytes.set(label, ALIGNMENT);
  for (const { from, offset } of arrays) bytes.set(from, start + offset);
  return bytes.buffer;
}

export function openParcel<T>(parcel: Parcel<T>): T {
  const labelSize = new Uint32Array(parcel, 0, 1)[0]!;
  const start = ALIGNMENT + aligned(labelSize);
  return JSON.parse(new TextDecoder().decode(new Uint8Array(parcel, ALIGNMENT, labelSize)), (_key, part: unknown) => {
    if (typeof part !== "object" || part === null || !("stowed" in part)) return part;
    const [kind, offset, length] = part.stowed as Stowed;
    return new ARRAYS[kind](parcel, start + offset, length);
  }) as T;
}
