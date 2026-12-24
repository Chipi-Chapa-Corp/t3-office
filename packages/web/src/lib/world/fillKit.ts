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

export function fillKit({ models, paints, lights, reels }: ThinKit): PackedKit {
  const { origin, x, y, z, facingX, facingY, excessZ, skin, paint, light, red, green, blue, code, jump } = Object.fromEntries(STREAMS.map((name) => [name, unwind(reels[name])])) as Record<Stream, Int32Array>;
  const vertexCount = models.reduce((sum, { vertices }) => sum + vertices, 0);
  const position = new Int16Array(vertexCount * PARTS);
  const normal = new Int8Array(vertexCount * PARTS);
  const tone = new Uint8Array(vertexCount * PARTS);
  const index = new Uint32Array(models.reduce((sum, { corners }) => sum + corners, 0));
  const packed: PackedModel[] = [];
  let [vertex, corner, drawn, spots, coats, painted, dyed, jumps] = [0, 0, 0, 0, 0, 0, 0, 0];
  for (const { name, vertices, corners, mirrored, isPainted, levels } of models) {
    const [firstVertex, firstCorner] = [vertex, corner];
    const [endVertex, endCorner] = [vertex + vertices, corner + corners];
    for (; vertex < endVertex - mirrored.vertices; vertex += 1) {
      const at = vertex * PARTS;
      const from = origin[drawn]!;
      drawn += 1;
      if (from === NEXT_LEAF_CORNER) {
        const worn = skinAt(normal, vertex - 1) + 1;
        const across = leafMove(worn, 0);
        position[at] = position[at - 4]! + across;
        position[at + 1] = position[at - 3]! + leafMove(worn, 1);
        position[at + 2] = position[at - 2]! + across;
        normal[at] = normal[at - 4]!;
        normal[at + 1] = normal[at - 3]!;
        normal[at + 2] = normal[at - 2]!;
        normal[at + 3] = packSkin(worn);
        tone[at] = tone[at - 4]!;
        tone[at + 1] = tone[at - 3]!;
        tone[at + 2] = tone[at - 2]!;
        continue;
      }
      const spot = from === NEW_SPOT ? spots : spots + NEXT_LEAF_CORNER - from;
      if (from === NEW_SPOT) spots += 1;
      position[at] = x[spot]!;
      position[at + 1] = y[spot]!;
      position[at + 2] = z[spot]!;
      const excess = excessZ[coats]!;
      const depth = depthOf(facingX[coats]!, facingY[coats]!) + (excess >> 1);
      normal[at] = facingX[coats]!;
      normal[at + 1] = facingY[coats]!;
      normal[at + 2] = excess & 1 ? -depth : depth;
      normal[at + 3] = packSkin(skin[coats]!);
      coats += 1;
      if (isPainted) {
        tint(tone, at, paints[paint[painted]!]!, lights[light[painted]!]!);
        painted += 1;
      } else {
        tone[at] = red[dyed]!;
        tone[at + 1] = green[dyed]!;
        tone[at + 2] = blue[dyed]!;
        dyed += 1;
      }
    }
    for (; vertex < endVertex; vertex += 1) {
      const at = vertex * PARTS;
      const twin = at - mirrored.vertices * PARTS;
      position[at] = -position[twin]!;
      position[at + 1] = position[twin + 1]!;
      position[at + 2] = position[twin + 2]!;
      normal[at] = -normal[twin]!;
      normal[at + 1] = normal[twin + 1]!;
      normal[at + 2] = normal[twin + 2]!;
      normal[at + 3] = normal[twin + 3]!;
      tone[at] = tone[twin]!;
      tone[at + 1] = tone[twin + 1]!;
      tone[at + 2] = tone[twin + 2]!;
    }
    let next = 0;
    for (; corner < endCorner - mirrored.corners; corner += 1) {
      const target = next - jump[jumps]!;
      jumps += 1;
      index[corner] = target + firstVertex;
      if (target >= next) next = target + 1;
    }
    for (; corner < endCorner; corner += 1) index[corner] = index[(endCorner - mirrored.corners) * 2 - 1 - corner]! + mirrored.vertices;
    const own = { position: position.subarray(firstVertex * PARTS, endVertex * PARTS), normal, tone, index: index.subarray(firstCorner, endCorner), levels };
    for (const model of packModel(name, own).models) packed.push({ ...model, start: firstCorner });
  }
  for (let i = 0; i < vertexCount; i += 1) tone[i * PARTS + 3] = code[i]!;
  return { position, normal, tone, index, models: packed };
}
