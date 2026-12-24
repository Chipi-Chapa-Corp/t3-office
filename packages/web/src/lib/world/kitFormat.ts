import type { SolidShape } from "@t3-office/protocol";
import type { Carver } from "./carver.ts";

export const KIT_UNIT = 32;
const FULL_REACH = 32767;
export const TO_UNIT = FULL_REACH / KIT_UNIT;
export const MATTE_CODE = 240;
export const STILL_LEAF = 1;
export const SHADOW_SUFFIX = "#shadow";
export const NEAR_SUFFIX = "#near";
export const LEVEL_SUFFIXES = ["#mid", "#far"] as const;
export const ACROSS_SUFFIX = "#across";

export const BARKS = { furrowed: 1, birch: 2, plane: 3, pine: 4, banded: 5, smooth: 6, leafy: 7 } as const;
export type Bark = keyof typeof BARKS;
export const BRANCH_SKIN = 8;

export const LEAF_KINDS = ["oval", "lobed", "star", "sprig", "needle", "petal", "feather"] as const;
export type LeafKind = (typeof LEAF_KINDS)[number];
export const DRIFT_SKIN = 16;
export const LEAF_SKIN = 24;
export const LEAF_SIZES = [102, 144, 194, 266, 348, 450, 594, 778] as const;
export const LEAF_CORNERS = [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const;
export const LEAF_FLEX = 4;

export interface Level {
  readonly vertices: number;
  readonly corners: number;
}

type Spot = readonly [number, number, number];

export interface GoodShape {
  readonly foot: readonly [number, number, number];
  readonly turn: readonly [number, number, number, number];
  readonly size: readonly [number, number, number];
  readonly girth: { readonly at: Spot; readonly half: Spot; readonly outside: Spot; readonly under: Spot; readonly ends: readonly [Spot, Spot] };
}

export interface PackedGood extends GoodShape {
  readonly kind: string;
  readonly start: number;
  readonly count: number;
}

export interface PackedGeometry {
  readonly position: Int16Array<ArrayBuffer>;
  readonly normal: Int8Array<ArrayBuffer>;
  readonly tone: Uint8Array<ArrayBuffer>;
  readonly index: Uint16Array<ArrayBuffer> | Uint32Array<ArrayBuffer>;
  readonly isSketch?: true;
  readonly levels?: readonly Level[];
  readonly goods?: readonly PackedGood[];
  readonly solids?: readonly SolidShape[];
}

export interface PackedModel {
  readonly name: string;
  readonly isSketch?: true;
  readonly start: number;
  readonly count: number;
  readonly low: readonly [number, number, number];
  readonly high: readonly [number, number, number];
  readonly radius: number;
  readonly good?: PackedGood;
}

export interface PackedKit extends Omit<PackedGeometry, "levels" | "goods" | "isSketch"> {
  readonly vertices: number;
  readonly corners: number;
  readonly models: readonly PackedModel[];
}

function boundsOf(position: Int16Array, corners: PackedGeometry["index"] | null = null): Pick<PackedModel, "low" | "high" | "radius"> {
  let [x0, y0, z0, x1, y1, z1] = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
  const { length } = corners ?? { length: position.length / 4 };
  for (let k = 0; k < length; k += 1) {
    const i = (corners ? corners[k]! : k) * 4;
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
  for (let k = 0; k < length; k += 1) {
    const i = (corners ? corners[k]! : k) * 4;
    const [dx, dy, dz] = [position[i]! - x, position[i + 1]! - y, position[i + 2]! - z];
    const distance = dx * dx + dy * dy + dz * dz;
    if (distance > reach) reach = distance;
  }
  return { low: [x0 / FULL_REACH, y0 / FULL_REACH, z0 / FULL_REACH], high: [x1 / FULL_REACH, y1 / FULL_REACH, z1 / FULL_REACH], radius: Math.sqrt(reach) / FULL_REACH };
}

export const goodName = (model: string, i: number): string => `${model}#${i + 1}`;
export const familyOf = (name: string): string => name.split("#")[0]!;
export const nearOf = (name: string): string => familyOf(name) + NEAR_SUFFIX + name.slice(familyOf(name).length);
export const shelfOf = (good: string): string => good.slice(0, good.lastIndexOf("#"));

export function packModel(name: string, { levels = [], goods = [], isSketch, ...geometry }: PackedGeometry): PackedKit {
  const sketched = isSketch && { isSketch };
  const { position, index } = geometry;
  return {
    ...geometry,
    vertices: position.length / 4,
    corners: index.length,
    models: [
      { name, ...sketched, start: 0, count: index.length, ...boundsOf(position) },
      ...levels.map(({ vertices, corners }, i) => ({ name: name + LEVEL_SUFFIXES[i], start: 0, count: corners, ...boundsOf(position.subarray(0, vertices * 4)) })),
      ...goods.map((good, i) => ({ name: goodName(name, i), ...sketched, start: good.start, count: good.count, ...boundsOf(position, index.subarray(good.start, good.start + good.count)), good })),
    ],
  };
}

export function carveRecipes(recipes: Readonly<Record<string, () => Pick<Carver, "build" | "buildCaster">>>): [string, PackedGeometry][] {
  return Object.entries(recipes).flatMap(([name, make]) => {
    const carver = make();
    const caster = carver.buildCaster();
    const body: [string, PackedGeometry] = [name, carver.build()];
    return caster ? [body, [name + SHADOW_SUFFIX, caster]] : [body];
  });
}

export function joinKits(kits: readonly PackedKit[], roomToGrow = 1): PackedKit {
  const vertices = kits.reduce((sum, kit) => sum + kit.vertices, 0);
  const corners = kits.reduce((sum, kit) => sum + kit.corners, 0);
  const numbers = Math.ceil(vertices * roomToGrow) * 4;
  const position = new Int16Array(numbers);
  const normal = new Int8Array(numbers);
  const tone = new Uint8Array(numbers);
  const index = new Uint32Array(Math.ceil(corners * roomToGrow));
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
  return { position, normal, tone, index, vertices, corners, models };
}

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
