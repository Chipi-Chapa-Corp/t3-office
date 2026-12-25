import type { PackedGeometry } from "./kitFormat.ts";
import { PER_METRE, type Stance } from "./stance.ts";

export interface PackedOutline {
  readonly position: Int16Array<ArrayBuffer>;
  readonly normal: Int8Array<ArrayBuffer>;
  readonly index: PackedGeometry["index"];
  readonly center: readonly [number, number, number];
  readonly radius: number;
}

export const MIDWAY_REACH = 62;
export const CLOSE_REACH = 31;
export type Reach = 0 | 1 | 2;

export interface PackedMasonry extends PackedOutline {
  readonly wall: Uint16Array<ArrayBuffer>;
  readonly style: Uint8Array<ArrayBuffer>;
  readonly plan: Uint16Array<ArrayBuffer>;
  readonly shown: readonly [close: number, midway: number, far: number];
}

const [SMALL, TINY] = [0.1, 0.05];
const [SHALLOW, FLAT] = [0.3, 0.1];
const SPOTS_PER_METRE = 512;
const QUAD_WORDS = 32;
const SHORT_INDEX_QUADS = 16384;
export const UNPACK_WALL = `/ ${SPOTS_PER_METRE}.0`;

export function pair(low: number, high: number): number {
  return (low + 0.5) | ((high + 0.5) << 16);
}

export const PLAN_STEPS = 512;
export const FLAT_BAYS = pair(PLAN_STEPS, PLAN_STEPS);

export function spot(u: number, v: number): number {
  return pair(u * SPOTS_PER_METRE, v * SPOTS_PER_METRE);
}

function reachOf(width: number, height: number): Reach {
  const narrow = width < height ? width : height;
  return narrow < TINY ? 2 : narrow < SMALL ? 1 : 0;
}

export function edgeReach(depth: number, width: number, height: number): Reach {
  return depth < FLAT || width < TINY || height < TINY ? 2 : depth < SHALLOW ? 1 : 0;
}

class Section {
  room: number;
  count = 0;
  words: Uint32Array;

  constructor(room: number) {
    this.room = room;
    this.words = new Uint32Array(room * QUAD_WORDS);
  }

  grow(): void {
    const { words, room, count } = this;
    this.room = room * 2;
    this.words = new Uint32Array(this.room * QUAD_WORDS);
    for (const [start, size] of [[0, 8], [8, 8], [16, 8], [24, 4], [28, 4]] as const) {
      this.words.set(words.subarray(room * start, room * start + count * size), this.room * start);
    }
  }
}

let shortPattern = new Uint16Array(0);
let longPattern = new Uint32Array(0);

function layPattern<T extends Uint16Array | Uint32Array>(index: T): T {
  for (let at = 0, first = 0; at < index.length; at += 6, first += 4) {
    index[at] = first;
    index[at + 1] = first + 1;
    index[at + 2] = first + 2;
    index[at + 3] = first;
    index[at + 4] = first + 2;
    index[at + 5] = first + 3;
  }
  return index;
}

function indexOf(quads: number): PackedGeometry["index"] {
  if (quads < SHORT_INDEX_QUADS) {
    if (shortPattern.length === 0) shortPattern = layPattern(new Uint16Array(SHORT_INDEX_QUADS * 6));
    return shortPattern.slice(0, quads * 6);
  }
  if (longPattern.length < quads * 6) longPattern = layPattern(new Uint32Array(quads * 6));
  return longPattern.slice(0, quads * 6);
}

export class QuadStore {
  night = 0;
  plainKind = 0;
  readonly #corners = new Uint32Array(36);
  readonly #sections: readonly [Section, Section, Section];
  #west = 0;
  #east = 0;
  #low = 0;
  #high = 0;
  #north = 0;
  #south = 0;

  constructor(room: number) {
    this.#sections = [new Section(room), new Section(room), new Section(room)];
  }

  open(): void {
    for (const section of this.#sections) section.count = 0;
    this.#west = this.#low = this.#north = 32767;
    this.#east = this.#high = this.#south = -32768;
  }

  mark(corner: number, { east, up, south, cosine, sine, lean }: Stance, x: number, y: number, z: number): void {
    const out = z + y * lean;
    const px = ((east + x * cosine + out * sine) << 16) >> 16;
    const py = ((up + y * PER_METRE) << 16) >> 16;
    const pz = ((south - x * sine + out * cosine) << 16) >> 16;
    this.#corners[corner * 2] = (px & 0xffff) | (py << 16);
    this.#corners[corner * 2 + 1] = pz & 0xffff;
    if (px < this.#west) this.#west = px;
    if (px > this.#east) this.#east = px;
    if (py < this.#low) this.#low = py;
    if (py > this.#high) this.#high = py;
    if (pz < this.#north) this.#north = pz;
    if (pz > this.#south) this.#south = pz;
  }

  put(a: number, b: number, c: number, d: number, width: number, height: number, facing: number, look: number, bays = FLAT_BAYS, seeds = 0, reach = reachOf(width, height)): void {
    const right = (width * SPOTS_PER_METRE + 0.5) | 0;
    const top = (height * SPOTS_PER_METRE + 0.5) << 16;
    this.#write(this.#sections[reach], a, b, c, d, right | top, 0, right, right | top, top, facing, look, bays, seeds);
  }

  edge(a: number, b: number, c: number, d: number, width: number, height: number, depth: number, facing: number, look: number): void {
    this.put(a, b, c, d, width, height, facing, look, FLAT_BAYS, 0, edgeReach(depth, width, height));
  }

  spread(size: number, spotA: number, spotB: number, spotC: number, spotD: number, facing: number, look: number, bays: number, seeds: number): void {
    this.#write(this.#sections[0], 0, 1, 2, 3, size, spotA, spotB, spotC, spotD, facing, look, bays, seeds);
  }

  #write(
    section: Section,
    a: number, b: number, c: number, d: number,
    size: number, spotA: number, spotB: number, spotC: number, spotD: number,
    facing: number, look: number, bays: number, seeds: number,
  ): void {
    if (this.plainKind !== 0 && look >>> 24 === 0) return this.#write(section, a, b, c, d, size, spotA, spotB, spotC, spotD, facing, look | this.plainKind, 0, 0);
    if (section.count === section.room) section.grow();
    const { words, room } = section;
    const corners = this.#corners;
    const quad = section.count;
    section.count = quad + 1;
    const position = quad * 8;
    words[position] = corners[a * 2]!;
    words[position + 1] = corners[a * 2 + 1]!;
    words[position + 2] = corners[b * 2]!;
    words[position + 3] = corners[b * 2 + 1]!;
    words[position + 4] = corners[c * 2]!;
    words[position + 5] = corners[c * 2 + 1]!;
    words[position + 6] = corners[d * 2]!;
    words[position + 7] = corners[d * 2 + 1]!;
    const wall = position + room * 8;
    words[wall] = spotA;
    words[wall + 1] = size;
    words[wall + 2] = spotB;
    words[wall + 3] = size;
    words[wall + 4] = spotC;
    words[wall + 5] = size;
    words[wall + 6] = spotD;
    words[wall + 7] = size;
    const plan = position + room * 16;
    words[plan] = bays;
    words[plan + 1] = seeds;
    words[plan + 2] = bays;
    words[plan + 3] = seeds;
    words[plan + 4] = bays;
    words[plan + 5] = seeds;
    words[plan + 6] = bays;
    words[plan + 7] = seeds;
    const normal = quad * 4 + room * 24;
    words[normal] = facing;
    words[normal + 1] = facing;
    words[normal + 2] = facing;
    words[normal + 3] = facing;
    const style = quad * 4 + room * 28;
    const dressed = look | this.night;
    words[style] = dressed;
    words[style + 1] = dressed;
    words[style + 2] = dressed;
    words[style + 3] = dressed;
  }

  get #count(): number {
    const [always, midway, close] = this.#sections;
    return always.count + midway.count + close.count;
  }

  #gather(start: number, size: number): ArrayBuffer {
    const gathered = new Uint32Array(this.#count * size);
    let to = 0;
    for (const { words, room, count } of this.#sections) {
      gathered.set(words.subarray(room * start, room * start + count * size), to);
      to += count * size;
    }
    return gathered.buffer;
  }

  outline(): PackedOutline {
    const [west, east, low, high, north, south] = [this.#west, this.#east, this.#low, this.#high, this.#north, this.#south];
    return {
      position: new Int16Array(this.#gather(0, 8)),
      normal: new Int8Array(this.#gather(24, 4)),
      index: indexOf(this.#count),
      center: [(west + east) / 2, (low + high) / 2, (north + south) / 2],
      radius: Math.sqrt((east - west) ** 2 + (high - low) ** 2 + (south - north) ** 2) / 2,
    };
  }

  pack(): PackedMasonry {
    const [always, midway] = this.#sections;
    return {
      ...this.outline(),
      wall: new Uint16Array(this.#gather(8, 8)),
      style: new Uint8Array(this.#gather(28, 4)),
      plan: new Uint16Array(this.#gather(16, 8)),
      shown: [this.#count * 6, (always.count + midway.count) * 6, always.count * 6],
    };
  }
}
