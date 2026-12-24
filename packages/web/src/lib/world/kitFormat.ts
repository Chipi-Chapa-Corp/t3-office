export const KIT_UNIT = 32;
export const MATTE_CODE = 240;
export const SHADOW_SUFFIX = "#shadow";

export interface PackedGeometry {
  readonly position: Int16Array<ArrayBuffer>;
  readonly normal: Int8Array<ArrayBuffer>;
  readonly tone: Uint8Array<ArrayBuffer>;
  readonly index: Uint16Array<ArrayBuffer> | Uint32Array<ArrayBuffer>;
}

export type PackedKit = ReadonlyMap<string, PackedGeometry>;

export function grown<T extends Int16Array | Int8Array | Uint8Array | Uint32Array | Float64Array>(from: T, to: T): T {
  to.set(from);
  return to;
}

export function packGeometry(position: Int16Array<ArrayBuffer>, normal: Int8Array<ArrayBuffer>, tone: Uint8Array<ArrayBuffer>, index: readonly number[]): PackedGeometry {
  return { position, normal, tone, index: position.length / 4 < 65536 ? Uint16Array.from(index) : Uint32Array.from(index) };
}
