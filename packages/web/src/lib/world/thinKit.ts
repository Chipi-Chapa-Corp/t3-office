import { deflateSync } from "node:zlib";
import { depthOf, type Half, leafMove, NEW_SPOT, NEXT_LEAF_CORNER, PARTS, skinAt, type Stream, STREAMS, type ThinKit, type ThinModel } from "./fillKit.ts";
import { LEAF_CORNERS, LEAF_SKIN, type PackedGeometry } from "./kitFormat.ts";
import { maskOf, type Reel } from "./reel.ts";

const FURTHEST_BACK = 253;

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

function stepsOf(values: readonly number[], mask: number): number[] {
  return values.map((value, i) => {
    const step = (value - (i === 0 ? 0 : values[i - 1]!)) & mask;
    return step > mask >> 1 ? (mask - step) * 2 + 1 : step * 2;
  });
}

function planesOf(values: readonly number[], width: number): Uint8Array<ArrayBuffer> {
  const bytes = new Uint8Array(values.length * width);
  for (let plane = 0; plane < width; plane += 1) bytes.set(values.map((value) => value >> (8 * plane)), plane * values.length);
  return bytes;
}

function wind(numbers: readonly number[]): Reel {
  const [low, high] = numbers.reduce(([least, most], number) => [Math.min(least, number), Math.max(most, number)], [0, 0]);
  const width = Math.max(1, Math.ceil(Math.log2(high - low + 1) / 8));
  const values = numbers.map((number) => number - low);
  const [plain, stepped] = [planesOf(values, width), planesOf(stepsOf(values, maskOf(width)), width)];
  const isStepped = deflateSync(stepped).length < deflateSync(plain).length;
  return { low, width, isStepped, bytes: isStepped ? stepped : plain };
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
      const spot = position.subarray(at, at + 3);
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
      const [facingX, facingY, facingZ] = [normal[at]!, normal[at + 1]!, normal[at + 2]!];
      streams.facingX.push(facingX);
      streams.facingY.push(facingY);
      streams.excessZ.push((Math.abs(facingZ) - depthOf(facingX, facingY)) * 2 + (facingZ < 0 ? 1 : 0));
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
