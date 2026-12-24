import { LEAF_CORNERS, LEAF_SIZES, LEAF_SKIN, type Level, type PackedGeometry, type PackedKit, type PackedModel, packModel, packSkin } from "./kitFormat.ts";
import { type Reel, unwind, wind } from "./reel.ts";
import { tint } from "./tint.ts";

const PARTS = 4;
const AXES = 3;
const NEW_SPOT = 0;
const NEXT_LEAF_CORNER = 1;
const FURTHEST_BACK = 253;
const FULL_FACING = 127;
const STREAMS = ["origin", "x", "y", "z", "side", "second", "third", "excess", "skin", "paint", "light", "red", "green", "blue", "code", "jump"] as const;

type Stream = (typeof STREAMS)[number];

interface Half {
  readonly vertices: number;
  readonly corners: number;
}

interface ThinModel extends Half {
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

function skinAt(normal: Int8Array, vertex: number): number {
  const packed = normal[vertex * PARTS + 3]!;
  return packed < 0 ? packed + 255 : packed;
}

function leafMove(skin: number, axis: 0 | 1): number {
  const corner = (skin - LEAF_SKIN) % LEAF_CORNERS.length;
  const half = LEAF_SIZES[((skin - LEAF_SKIN - corner) / LEAF_CORNERS.length) % LEAF_SIZES.length]!;
  const move = (LEAF_CORNERS[corner]![axis] - LEAF_CORNERS[corner - 1]![axis]) * half;
  return axis === 0 ? move / 2 : move;
}

function isNextLeafCorner({ position, normal, tone }: PackedGeometry, vertex: number): boolean {
  const skin = skinAt(normal, vertex);
  if (skin <= LEAF_SKIN || (skin - LEAF_SKIN) % LEAF_CORNERS.length === 0 || vertex === 0 || skinAt(normal, vertex - 1) !== skin - 1) return false;
  const at = vertex * PARTS;
  return [leafMove(skin, 0), leafMove(skin, 1), leafMove(skin, 0)].every((move, axis) => {
    const isSameCoat = normal[at + axis] === normal[at + axis - PARTS] && tone[at + axis] === tone[at + axis - PARTS];
    return isSameCoat && position[at + axis]! - position[at + axis - PARTS]! === move;
  });
}

function findMirrored({ position, normal, tone, index }: PackedGeometry): Half {
  const count = position.length / PARTS;
  const first = index.at(-1)!;
  const vertices = count - first;
  const corners = Array.from(index).filter((vertex) => vertex >= first).length;
  const isMirror =
    vertices * 2 <= count &&
    corners * 2 <= index.length &&
    Array.from({ length: vertices }, (_, i) => (first + i) * PARTS).every((at) => {
      const twin = at - vertices * PARTS;
      const isTwin = [1, 2, 3].every((part) => position[at + part] === position[twin + part] && normal[at + part] === normal[twin + part]);
      return isTwin && position[at] === -position[twin]! && normal[at] === -normal[twin]! && [0, 1, 2].every((part) => tone[at + part] === tone[twin + part]);
    }) &&
    Array.from({ length: corners }, (_, i) => i).every((i) => index[index.length - 1 - i] === index[index.length - corners * 2 + i]! + vertices);
  return isMirror ? { vertices, corners } : { vertices: 0, corners: 0 };
}

function lengthLeft(second: number, third: number): number {
  return Math.round(Math.sqrt(Math.max(0, FULL_FACING * FULL_FACING - second * second - third * third)));
}

export function thinKit(models: readonly (readonly [name: string, geometry: PackedGeometry])[]): ThinKit {
  const streams = Object.fromEntries(STREAMS.map((name) => [name, []])) as unknown as Record<Stream, number[]>;
  const paints = new Map<number, number>();
  const lights = Float64Array.from(new Set(models.flatMap(([, { dye }]) => (dye ? [...dye.light] : [])))).sort();
  const lightNumbers = new Map([...lights].map((light, i) => [light, i]));
  const thinModel = ([name, geometry]: readonly [string, PackedGeometry]): ThinModel => {
    const { position, normal, tone, index, dye, levels = [] } = geometry;
    const [vertices, corners] = [position.length / PARTS, index.length];
    const mirrored = findMirrored(geometry);
    const spots = new Map<string, number>();
    let spotCount = 0;
    for (let vertex = 0; vertex < vertices; vertex += 1) streams.code.push(tone[vertex * PARTS + 3]!);
    for (let vertex = 0; vertex < vertices - mirrored.vertices; vertex += 1) {
      if (isNextLeafCorner(geometry, vertex)) {
        streams.origin.push(NEXT_LEAF_CORNER);
        continue;
      }
      const at = vertex * PARTS;
      const spot = position.subarray(at, at + AXES);
      const back = spotCount - (spots.get(spot.join()) ?? -Infinity);
      if (back <= FURTHEST_BACK) streams.origin.push(NEXT_LEAF_CORNER + back);
      else {
        streams.origin.push(NEW_SPOT);
        streams.x.push(spot[0]!);
        streams.y.push(spot[1]!);
        streams.z.push(spot[2]!);
        spots.set(spot.join(), spotCount);
        spotCount += 1;
      }
      const facing = [...normal.subarray(at, at + AXES)];
      const lengths = facing.map(Math.abs);
      const axis = lengths.indexOf(Math.max(...lengths));
      const [second, third] = [facing[(axis + 1) % AXES]!, facing[(axis + 2) % AXES]!];
      streams.side.push(axis * 2 + (facing[axis]! < 0 ? 1 : 0));
      streams.second.push(second);
      streams.third.push(third);
      streams.excess.push(lengths[axis]! - lengthLeft(second, third));
      streams.skin.push(skinAt(normal, vertex));
      if (dye) {
        const paint = dye.paint[vertex]!;
        if (!paints.has(paint)) paints.set(paint, paints.size);
        streams.paint.push(paints.get(paint)!);
        streams.light.push(lightNumbers.get(dye.light[vertex]!)!);
      } else {
        streams.red.push(tone[at]!);
        streams.green.push(tone[at + 1]!);
        streams.blue.push(tone[at + 2]!);
      }
    }
    for (let i = 0, next = 0; i < corners - mirrored.corners; i += 1) {
      streams.jump.push(next - index[i]!);
      next = Math.max(next, index[i]! + 1);
    }
    return { name, vertices, corners, mirrored, isPainted: dye !== undefined, levels };
  };
  const thinned = models.map(thinModel);
  const reels = Object.fromEntries(STREAMS.map((name) => [name, wind(streams[name])])) as Record<Stream, Reel>;
  return { models: thinned, paints: Uint32Array.from(paints.keys()), lights, reels };
}

export function fillKit({ models, paints, lights, reels }: ThinKit): PackedKit {
  const { origin, x, y, z, side, second, third, excess, skin, paint, light, red, green, blue, code, jump } = Object.fromEntries(STREAMS.map((name) => [name, unwind(reels[name])])) as Record<Stream, Int32Array>;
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
      const axis = side[coats]! >> 1;
      const length = lengthLeft(second[coats]!, third[coats]!) + excess[coats]!;
      normal[at + axis] = side[coats]! & 1 ? -length : length;
      normal[at + ((axis + 1) % AXES)] = second[coats]!;
      normal[at + ((axis + 2) % AXES)] = third[coats]!;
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
