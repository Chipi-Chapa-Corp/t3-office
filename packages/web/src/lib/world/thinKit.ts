import { LEAF_CORNERS, LEAF_SIZES, LEAF_SKIN, type Level, type PackedGeometry, type PackedKit, packModel, packSkin } from "./kitFormat.ts";
import { type Reel, unwind, wind } from "./reel.ts";
import { tint } from "./tint.ts";

const PARTS = 4;
const NEW_SPOT = 0;
const NEXT_LEAF_CORNER = 1;
const FURTHEST_BACK = 253;
const SHADES = 1 << 16;
const COARSE = 1 << 10;
const FULL_FACING = 127;
const STREAMS = ["origin", "x", "y", "z", "facingX", "facingY", "excessZ", "skin", "paint", "shade", "red", "green", "blue", "code", "jump"] as const;

const probe = new Uint8Array(3);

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
  readonly reels: Readonly<Record<Stream, Reel>>;
}

function skinAt(normal: Int8Array, vertex: number): number {
  const packed = normal[vertex * PARTS + 3]!;
  return packed < 0 ? packed + 255 : packed;
}

function leafStep(skin: number): readonly [across: number, up: number] | null {
  const corner = (skin - LEAF_SKIN) % LEAF_CORNERS.length;
  if (corner <= 0) return null;
  const half = LEAF_SIZES[((skin - LEAF_SKIN - corner) / LEAF_CORNERS.length) % LEAF_SIZES.length]!;
  const [[x, y], [lastX, lastY]] = [LEAF_CORNERS[corner]!, LEAF_CORNERS[corner - 1]!];
  return [((x - lastX) * half) / 2, (y - lastY) * half];
}

function isNextLeafCorner({ position, normal, tone }: PackedGeometry, vertex: number): boolean {
  const skin = skinAt(normal, vertex);
  const step = leafStep(skin);
  if (!step || vertex === 0 || skinAt(normal, vertex - 1) !== skin - 1) return false;
  const at = vertex * PARTS;
  return [step[0], step[1], step[0]].every((move, part) => {
    const isSameCoat = normal[at + part] === normal[at + part - PARTS] && tone[at + part] === tone[at + part - PARTS];
    return isSameCoat && position[at + part]! - position[at + part - PARTS]! === move;
  });
}

function depthOf(x: number, y: number): number {
  return Math.round(Math.sqrt(Math.max(0, FULL_FACING * FULL_FACING - x * x - y * y)));
}

function excessOf(x: number, y: number, z: number): number {
  return (Math.abs(z) - depthOf(x, y)) * 2 + (z < 0 ? 1 : 0);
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

function isTinted(paint: number, shade: number, red: number, green: number, blue: number): boolean {
  tint(probe, 0, paint, 1 - shade / SHADES);
  return probe[0] === red && probe[1] === green && probe[2] === blue;
}

function findShade(known: ReadonlySet<number>, paint: number, red: number, green: number, blue: number): number {
  for (const shade of known) if (isTinted(paint, shade, red, green, blue)) return shade;
  for (let step = COARSE; step >= 1; step /= 2) {
    for (let shade = 0; shade < SHADES; shade += step) if (isTinted(paint, shade, red, green, blue)) return shade;
  }
  throw new Error(`No light turns ${paint.toString(16)} into ${red}, ${green}, ${blue}`);
}

export function thinKit(models: readonly (readonly [name: string, geometry: PackedGeometry])[]): ThinKit {
  const streams = Object.fromEntries(STREAMS.map((name) => [name, []])) as unknown as Record<Stream, number[]>;
  const paints = new Map<number, number>();
  const shades = new Map<string, number>();
  const known = new Set<number>();
  let lastShade = 0;
  const thinModel = ([name, geometry]: readonly [string, PackedGeometry]): ThinModel => {
    const { position, normal, tone, index, paint, levels = [] } = geometry;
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
      const [x, y, z] = position.subarray(at, at + 3) as unknown as [number, number, number];
      const [red, green, blue] = tone.subarray(at, at + 3) as unknown as [number, number, number];
      const spot = `${x},${y},${z}`;
      const back = spotCount - (spots.get(spot) ?? -Infinity);
      if (back <= FURTHEST_BACK) streams.origin.push(NEXT_LEAF_CORNER + back);
      else {
        streams.origin.push(NEW_SPOT);
        streams.x.push(x);
        streams.y.push(y);
        streams.z.push(z);
        spots.set(spot, spotCount);
        spotCount += 1;
      }
      streams.facingX.push(normal[at]!);
      streams.facingY.push(normal[at + 1]!);
      streams.excessZ.push(excessOf(normal[at]!, normal[at + 1]!, normal[at + 2]!));
      streams.skin.push(skinAt(normal, vertex));
      if (paint) {
        const color = paint[vertex]!;
        const look = `${color},${red},${green},${blue}`;
        if (!paints.has(color)) paints.set(color, paints.size);
        if (!isTinted(color, lastShade, red, green, blue)) {
          if (!shades.has(look)) shades.set(look, findShade(known, color, red, green, blue));
          lastShade = shades.get(look)!;
          known.add(lastShade);
        }
        streams.paint.push(paints.get(color)!);
        streams.shade.push(lastShade);
      } else {
        streams.red.push(red);
        streams.green.push(green);
        streams.blue.push(blue);
      }
    }
    for (let i = 0, next = 0; i < corners - mirrored.corners; i += 1) {
      streams.jump.push(next - index[i]!);
      next = Math.max(next, index[i]! + 1);
    }
    return { name, vertices, corners, mirrored, isPainted: paint !== undefined, levels };
  };
  const thinned = models.map(thinModel);
  const reels = Object.fromEntries(STREAMS.map((name) => [name, wind(streams[name])])) as Record<Stream, Reel>;
  return { models: thinned, paints: Uint32Array.from(paints.keys()), reels };
}

export function fillKit({ models, paints, reels }: ThinKit): PackedKit {
  const { origin, x, y, z, facingX, facingY, excessZ, skin, paint, shade, red, green, blue, code, jump } = Object.fromEntries(STREAMS.map((name) => [name, unwind(reels[name])])) as Record<Stream, Int32Array>;
  const vertexCount = models.reduce((sum, { vertices }) => sum + vertices, 0);
  const position = new Int16Array(vertexCount * PARTS);
  const normal = new Int8Array(vertexCount * PARTS);
  const tone = new Uint8Array(vertexCount * PARTS);
  const index = new Uint32Array(models.reduce((sum, { corners }) => sum + corners, 0));
  let [vertex, corner, drawn, spots, coats, painted, dyed, jumps] = [0, 0, 0, 0, 0, 0, 0, 0];
  const placed = models.map(({ name, vertices, corners, mirrored, isPainted, levels }) => {
    const [firstVertex, firstCorner] = [vertex, corner];
    const [endVertex, endCorner] = [vertex + vertices, corner + corners];
    for (; vertex < endVertex - mirrored.vertices; vertex += 1) {
      const at = vertex * PARTS;
      const from = origin[drawn]!;
      drawn += 1;
      if (from === NEXT_LEAF_CORNER) {
        const worn = skinAt(normal, vertex - 1) + 1;
        const [across, up] = leafStep(worn)!;
        for (let part = 0; part < 3; part += 1) {
          position[at + part] = position[at - PARTS + part]! + (part === 1 ? up : across);
          normal[at + part] = normal[at - PARTS + part]!;
          tone[at + part] = tone[at - PARTS + part]!;
        }
        normal[at + 3] = packSkin(worn);
        continue;
      }
      const spot = from === NEW_SPOT ? spots : spots + NEXT_LEAF_CORNER - from;
      if (from === NEW_SPOT) spots += 1;
      position[at] = x[spot]!;
      position[at + 1] = y[spot]!;
      position[at + 2] = z[spot]!;
      normal[at] = facingX[coats]!;
      normal[at + 1] = facingY[coats]!;
      const excess = excessZ[coats]!;
      const depth = depthOf(facingX[coats]!, facingY[coats]!) + (excess >> 1);
      normal[at + 2] = excess & 1 ? -depth : depth;
      normal[at + 3] = packSkin(skin[coats]!);
      coats += 1;
      if (isPainted) {
        tint(tone, at, paints[paint[painted]!]!, 1 - shade[painted]! / SHADES);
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
    return packModel(name, own).models.map((model) => ({ ...model, start: firstCorner }));
  });
  for (let i = 0; i < vertexCount; i += 1) tone[i * PARTS + 3] = code[i]!;
  return { position, normal, tone, index, models: placed.flat() };
}
