export const KIT_UNIT = 32;
const FROM_UNIT = 1 / 32767;
export const TO_UNIT = 32767 / KIT_UNIT;
export const MATTE_CODE = 240;
export const SHADOW_SUFFIX = "#shadow";

export interface PackedGeometry {
  readonly position: Int16Array<ArrayBuffer>;
  readonly normal: Int8Array<ArrayBuffer>;
  readonly tone: Uint8Array<ArrayBuffer>;
  readonly index: Uint16Array<ArrayBuffer> | Uint32Array<ArrayBuffer>;
}

export type PackedShape = readonly [name: string, geometry: PackedGeometry];

export interface PackedModel extends PackedGeometry {
  readonly center: readonly [number, number, number];
  readonly radius: number;
}

export type PackedKit = readonly (readonly [name: string, model: PackedModel])[];

export function measure(geometry: PackedGeometry): PackedModel {
  const { position } = geometry;
  const low = [Infinity, Infinity, Infinity];
  const high = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < position.length; i += 4) {
    for (let axis = 0; axis < 3; axis += 1) {
      const value = position[i + axis]!;
      if (value < low[axis]!) low[axis] = value;
      if (value > high[axis]!) high[axis] = value;
    }
  }
  const [x, y, z] = low.map((value, axis) => (value + high[axis]!) / 2) as [number, number, number];
  let reach = 0;
  for (let i = 0; i < position.length; i += 4) {
    reach = Math.max(reach, (position[i]! - x) ** 2 + (position[i + 1]! - y) ** 2 + (position[i + 2]! - z) ** 2);
  }
  return { ...geometry, center: [x * FROM_UNIT, y * FROM_UNIT, z * FROM_UNIT], radius: Math.sqrt(reach) * FROM_UNIT };
}

export function grown<T extends Int16Array | Int8Array | Uint8Array | Uint32Array | Float64Array>(from: T, to: T): T {
  to.set(from);
  return to;
}

export function packIndex(index: Uint32Array, vertexCount: number): PackedGeometry["index"] {
  return vertexCount < 65536 ? Uint16Array.from(index) : Uint32Array.from(index);
}
