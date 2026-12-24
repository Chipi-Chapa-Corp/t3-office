import { LEAF_CORNERS, LEAF_SIZES, LEAF_SKIN, type Level, type PackedKit, type PackedModel, packModel, packSkin } from "./kitFormat.ts";
import { type Reel, unwind } from "./reel.ts";
import { tint } from "./tint.ts";

export const PARTS = 4;
export const NEW_SPOT = 0;
export const NEXT_LEAF_CORNER = 1;
const FULL_FACING = 127;
export const STREAMS = ["origin", "x", "y", "z", "facingX", "facingY", "excessZ", "skin", "paint", "light", "red", "green", "blue", "code", "jump"] as const;

export type Stream = (typeof STREAMS)[number];

export interface Half {
  readonly vertices: number;
  readonly corners: number;
}

export interface ThinModel extends Half {
  readonly name: string;
  readonly mirrored: Half;
  readonly isPainted: boolean;
  readonly levels: readonly Level[];
}

export interface ThinKit {
  readonly models: readonly ThinModel[];
  readonly paints: Uint32Array<ArrayBuffer>;
  readonly lights: Float64Array<ArrayBuffer>;
  readonly reels: Readonly<Record<Stream, Reel>>;
}

export function skinAt(normal: Int8Array, vertex: number): number {
  const packed = normal[vertex * PARTS + 3]!;
  return packed < 0 ? packed + 255 : packed;
}

export function leafMove(skin: number, axis: 0 | 1): number {
  const corner = (skin - LEAF_SKIN) % LEAF_CORNERS.length;
  const half = LEAF_SIZES[((skin - LEAF_SKIN - corner) / LEAF_CORNERS.length) % LEAF_SIZES.length]!;
  const move = (LEAF_CORNERS[corner]![axis] - LEAF_CORNERS[corner - 1]![axis]) * half;
  return axis === 0 ? move / 2 : move;
}

export function depthOf(x: number, y: number): number {
  return Math.round(Math.sqrt(Math.max(0, FULL_FACING * FULL_FACING - x * x - y * y)));
}

function wordsOf({ buffer, byteLength }: Int16Array | Int8Array | Uint8Array): Uint32Array {
  return new Uint32Array(buffer, 0, byteLength / Uint32Array.BYTES_PER_ELEMENT);
}

function gather(target: Uint32Array, source: Uint32Array, from: Int32Array): void {
  for (let vertex = 0; vertex < from.length; vertex += 1) target[vertex] = source[from[vertex]!]!;
}

function gatherPairs(target: Uint32Array, source: Uint32Array, from: Int32Array): void {
  for (let vertex = 0; vertex < from.length; vertex += 1) {
    target[vertex * 2] = source[from[vertex]! * 2]!;
    target[vertex * 2 + 1] = source[from[vertex]! * 2 + 1]!;
  }
}

function mirror(numbers: Int16Array | Int8Array, first: number, end: number): void {
  for (let at = first * PARTS; at < end * PARTS; at += PARTS) numbers[at] = -numbers[at]!;
}

function layFacings(reels: ThinKit["reels"]): Int8Array {
  const facings = new Int8Array(reels.skin.count * PARTS);
  unwind(reels.facingX, facings, 0, PARTS);
  unwind(reels.facingY, facings, 1, PARTS);
  unwind(reels.skin, facings, 3, PARTS);
  const excess = unwind(reels.excessZ);
  for (let coat = 0; coat < excess.length; coat += 1) {
    const at = coat * PARTS;
    const depth = depthOf(facings[at]!, facings[at + 1]!) + (excess[coat]! >> 1);
    facings[at + 2] = excess[coat]! & 1 ? -depth : depth;
  }
  return facings;
}

function laySpots(reels: ThinKit["reels"]): Int16Array {
  const spots = new Int16Array(reels.x.count * PARTS);
  unwind(reels.x, spots, 0, PARTS);
  unwind(reels.y, spots, 1, PARTS);
  unwind(reels.z, spots, 2, PARTS);
  return spots;
}

function growLeaves(position: Int16Array, normal: Int8Array, leaves: readonly number[]): void {
  for (const vertex of leaves) {
    const at = vertex * PARTS;
    const skin = skinAt(normal, vertex - 1) + 1;
    const across = leafMove(skin, 0);
    position[at] = position[at - PARTS]! + across;
    position[at + 1] = position[at - PARTS + 1]! + leafMove(skin, 1);
    position[at + 2] = position[at - PARTS + 2]! + across;
    normal[at + 3] = packSkin(skin);
  }
}

export function fillKit({ models, paints, lights, reels }: ThinKit): PackedKit {
  const [origin, paint, light, jump] = [unwind(reels.origin), unwind(reels.paint), unwind(reels.light), unwind(reels.jump)];
  const vertexCount = reels.code.count;
  const [spotOf, coatOf] = [new Int32Array(vertexCount), new Int32Array(vertexCount)];
  const tones = new Uint8Array(reels.skin.count * PARTS);
  const dyes = new Uint8Array(reels.red.count * PARTS);
  unwind(reels.red, dyes, 0, PARTS);
  unwind(reels.green, dyes, 1, PARTS);
  unwind(reels.blue, dyes, 2, PARTS);
  const leaves: number[] = [];
  let [vertex, drawn, spots, coats, painted, dyed] = [0, 0, 0, 0, 0, 0];
  for (const { vertices, mirrored, isPainted } of models) {
    const [firstCoat, end] = [coats, vertex + vertices];
    for (; vertex < end - mirrored.vertices; vertex += 1) {
      const from = origin[drawn]!;
      drawn += 1;
      if (from === NEXT_LEAF_CORNER) leaves.push(vertex);
      else coats += 1;
      if (from === NEW_SPOT) spots += 1;
      spotOf[vertex] = from <= NEXT_LEAF_CORNER ? spots - 1 : spots + NEXT_LEAF_CORNER - from;
      coatOf[vertex] = coats - 1;
    }
    spotOf.copyWithin(vertex, vertex - mirrored.vertices, vertex);
    coatOf.copyWithin(vertex, vertex - mirrored.vertices, vertex);
    vertex = end;
    if (isPainted) {
      for (let coat = firstCoat; coat < coats; coat += 1, painted += 1) tint(tones, coat * PARTS, paints[paint[painted]!]!, lights[light[painted]!]!);
    } else {
      tones.set(dyes.subarray(dyed * PARTS, (dyed + coats - firstCoat) * PARTS), firstCoat * PARTS);
      dyed += coats - firstCoat;
    }
  }
  const [position, normal, tone] = [new Int16Array(vertexCount * PARTS), new Int8Array(vertexCount * PARTS), new Uint8Array(vertexCount * PARTS)];
  gatherPairs(wordsOf(position), wordsOf(laySpots(reels)), spotOf);
  gather(wordsOf(normal), wordsOf(layFacings(reels)), coatOf);
  gather(wordsOf(tone), wordsOf(tones), coatOf);
  unwind(reels.code, tone, 3, PARTS);
  growLeaves(position, normal, leaves);
  const index = new Uint32Array(models.reduce((sum, { corners }) => sum + corners, 0));
  const packed: PackedModel[] = [];
  let [firstVertex, corner, jumps] = [0, 0, 0];
  for (const { name, vertices, corners, mirrored, levels } of models) {
    const [firstCorner, endVertex, endCorner] = [corner, firstVertex + vertices, corner + corners];
    mirror(position, endVertex - mirrored.vertices, endVertex);
    mirror(normal, endVertex - mirrored.vertices, endVertex);
    let next = firstVertex;
    for (; corner < endCorner - mirrored.corners; corner += 1, jumps += 1) {
      const target = next - jump[jumps]!;
      index[corner] = target;
      if (target >= next) next = target + 1;
    }
    for (; corner < endCorner; corner += 1) index[corner] = index[(endCorner - mirrored.corners) * 2 - 1 - corner]! + mirrored.vertices;
    const own = { position: position.subarray(firstVertex * PARTS, endVertex * PARTS), normal, tone, index: index.subarray(firstCorner, endCorner), levels };
    for (const model of packModel(name, own).models) packed.push({ ...model, start: firstCorner });
    firstVertex = endVertex;
  }
  return { position, normal, tone, index, models: packed };
}
