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

export interface PackedModel {
  readonly name: string;
  readonly start: number;
  readonly count: number;
  readonly center: readonly [number, number, number];
  readonly radius: number;
}

export interface PackedKit extends PackedGeometry {
  readonly models: readonly PackedModel[];
}

function boundsOf(position: Int16Array): Pick<PackedModel, "center" | "radius"> {
  let [x0, y0, z0, x1, y1, z1] = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
  for (let i = 0; i < position.length; i += 4) {
    const x = position[i]!;
    const y = position[i + 1]!;
    const z = position[i + 2]!;
    if (x < x0) x0 = x;
    if (x > x1) x1 = x;
    if (y < y0) y0 = y;
    if (y > y1) y1 = y;
    if (z < z0) z0 = z;
    if (z > z1) z1 = z;
  }
  const [x, y, z] = [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2];
  let reach = 0;
  for (let i = 0; i < position.length; i += 4) {
    const [dx, dy, dz] = [position[i]! - x, position[i + 1]! - y, position[i + 2]! - z];
    const distance = dx * dx + dy * dy + dz * dz;
    if (distance > reach) reach = distance;
  }
  return { center: [x * FROM_UNIT, y * FROM_UNIT, z * FROM_UNIT], radius: Math.sqrt(reach) * FROM_UNIT };
}

export function packModel(name: string, geometry: PackedGeometry): PackedKit {
  return { ...geometry, models: [{ name, start: 0, count: geometry.index.length, ...boundsOf(geometry.position) }] };
}

export function joinKits(kits: readonly PackedKit[]): PackedKit {
  const numbers = kits.reduce((sum, { position }) => sum + position.length, 0);
  const corners = kits.reduce((sum, { index }) => sum + index.length, 0);
  const position = new Int16Array(numbers);
  const normal = new Int8Array(numbers);
  const tone = new Uint8Array(numbers);
  const index = new Uint32Array(corners);
  let at = 0;
  let start = 0;
  const models = kits.flatMap((kit) => {
    const first = start;
    const vertex = at / 4;
    position.set(kit.position, at);
    normal.set(kit.normal, at);
    tone.set(kit.tone, at);
    for (let i = 0; i < kit.index.length; i += 1) index[first + i] = kit.index[i]! + vertex;
    at += kit.position.length;
    start += kit.index.length;
    return kit.models.map((model) => ({ ...model, start: model.start + first }));
  });
  return { position, normal, tone, index, models };
}

export function grown<T extends Int16Array | Int8Array | Uint8Array | Uint32Array | Float64Array>(from: T, to: T): T {
  to.set(from);
  return to;
}

export function packIndex(index: Uint32Array, vertexCount: number): PackedGeometry["index"] {
  return vertexCount < 65536 ? Uint16Array.from(index) : Uint32Array.from(index);
}
