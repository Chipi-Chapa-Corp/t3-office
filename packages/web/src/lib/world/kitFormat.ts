export const KIT_UNIT = 32;
export const TO_UNIT = 32767 / KIT_UNIT;
export const MATTE_CODE = 240;
export const SHADOW_SUFFIX = "#shadow";
export const LEVEL_SUFFIXES = ["#mid", "#far"] as const;

export const BARKS = { furrowed: 1, birch: 2, plane: 3, pine: 4, banded: 5, smooth: 6, leafy: 7 } as const;
export type Bark = keyof typeof BARKS;
export const BRANCH_SKIN = 8;

export const LEAF_KINDS = ["oval", "lobed", "star", "sprig", "needle", "petal", "feather"] as const;
export type LeafKind = (typeof LEAF_KINDS)[number];
export const LEAF_SKIN = 24;
export const LEAF_SIZES = [102, 144, 194, 266, 348, 450, 594, 778] as const;
export const LEAF_CORNERS = [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const;
export const LEAF_FLEX = 4;

export interface Level {
  readonly vertices: number;
  readonly corners: number;
}

export interface PackedGeometry {
  readonly position: Int16Array<ArrayBuffer>;
  readonly normal: Int8Array<ArrayBuffer>;
  readonly tone: Uint8Array<ArrayBuffer>;
  readonly index: Uint16Array<ArrayBuffer> | Uint32Array<ArrayBuffer>;
  readonly levels?: readonly Level[];
}

export type PackedKit = ReadonlyMap<string, PackedGeometry>;

export function grown<T extends Int16Array | Int8Array | Uint8Array | Uint32Array | Float64Array>(from: T, to: T): T {
  to.set(from);
  return to;
}

export function packIndex(index: Uint32Array, vertexCount: number): PackedGeometry["index"] {
  return vertexCount < 65536 ? Uint16Array.from(index) : Uint32Array.from(index);
}

export function packSkin(skin: number): number {
  return skin > 127 ? skin - 255 : skin;
}
