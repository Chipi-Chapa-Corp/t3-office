import type { PackedGeometry } from "./kitFormat.ts";
import { PER_METRE, type Stance } from "./stance.ts";

export interface PackedOutline {
  readonly position: Int16Array<ArrayBuffer>;
  readonly normal: Int8Array<ArrayBuffer>;
  readonly index: PackedGeometry["index"];
  readonly center: readonly [number, number, number];
  readonly radius: number;
}

export interface PackedMasonry extends PackedOutline {
  readonly wall: Uint16Array<ArrayBuffer>;
  readonly style: Uint8Array<ArrayBuffer>;
  readonly plan: Uint16Array<ArrayBuffer>;
  readonly coarseCount: number;
}

const FINE_WIDTH = 0.1;
const SPOTS_PER_METRE = 512;
const QUAD_WORDS = 32;
const SHORT_INDEX_QUADS = 16384;
const FIRST_ROOM = 16384;
export const UNPACK_WALL = `/ ${SPOTS_PER_METRE}.0`;

export function pair(low: number, high: number): number {
  return (low + 0.5) | ((high + 0.5) << 16);
}

export function spot(u: number, v: number): number {
  return pair(u * SPOTS_PER_METRE, v * SPOTS_PER_METRE);
}

class Section {
  room = FIRST_ROOM;
  count = 0;
  words = new Uint32Array(FIRST_ROOM * QUAD_WORDS);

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
  readonly #corners = new Uint32Array(36);
  readonly #coarse = new Section();
  readonly #fine = new Section();
  #west = 0;
  #east = 0;
  #low = 0;
  #high = 0;
  #north = 0;
  #south = 0;

  open(): void {
    this.#coarse.count = 0;
    this.#fine.count = 0;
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

  put(a: number, b: number, c: number, d: number, width: number, height: number, facing: number, look: number, bays: number, seeds: number): void {
    const right = (width * SPOTS_PER_METRE + 0.5) | 0;
    const top = (height * SPOTS_PER_METRE + 0.5) << 16;
    this.#write(width < FINE_WIDTH || height < FINE_WIDTH ? this.#fine : this.#coarse, a, b, c, d, right | top, 0, right, right | top, top, facing, look, bays, seeds);
  }

  spread(size: number, spotA: number, spotB: number, spotC: number, spotD: number, facing: number, look: number, bays: number, seeds: number): void {
    this.#write(this.#coarse, 0, 1, 2, 3, size, spotA, spotB, spotC, spotD, facing, look, bays, seeds);
  }

  #write(
    section: Section,
    a: number, b: number, c: number, d: number,
    size: number, spotA: number, spotB: number, spotC: number, spotD: number,
    facing: number, look: number, bays: number, seeds: number,
  ): void {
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
    words[style] = look;
    words[style + 1] = look;
    words[style + 2] = look;
    words[style + 3] = look;
  }

  #gather(start: number, size: number): ArrayBuffer {
    const [coarse, fine] = [this.#coarse, this.#fine];
    const words = new Uint32Array((coarse.count + fine.count) * size);
    words.set(coarse.words.subarray(coarse.room * start, coarse.room * start + coarse.count * size));
    words.set(fine.words.subarray(fine.room * start, fine.room * start + fine.count * size), coarse.count * size);
    return words.buffer;
  }

  outline(): PackedOutline {
    const [west, east, low, high, north, south] = [this.#west, this.#east, this.#low, this.#high, this.#north, this.#south];
    return {
      position: new Int16Array(this.#gather(0, 8)),
      normal: new Int8Array(this.#gather(24, 4)),
      index: indexOf(this.#coarse.count + this.#fine.count),
      center: [(west + east) / 2, (low + high) / 2, (north + south) / 2],
      radius: Math.sqrt((east - west) ** 2 + (high - low) ** 2 + (south - north) ** 2) / 2,
    };
  }

  pack(): PackedMasonry {
    return {
      ...this.outline(),
      wall: new Uint16Array(this.#gather(8, 8)),
      style: new Uint8Array(this.#gather(28, 4)),
      plan: new Uint16Array(this.#gather(16, 8)),
      coarseCount: this.#coarse.count * 6,
    };
  }
}
