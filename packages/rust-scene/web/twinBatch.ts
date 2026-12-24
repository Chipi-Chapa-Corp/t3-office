import type { Reader } from "./reader.ts";
import type { Device } from "./twinDevice.ts";
import { maxScale } from "./twinMath.ts";

const RESORT_DISTANCE = 1.5;
const SLOT_FLOATS = 16;

class Dirty {
  first = Infinity;
  last = -1;

  add(slot: number): void {
    if (slot < this.first) this.first = slot;
    if (slot > this.last) this.last = slot;
  }

  upload(device: Device, texture: number): void {
    if (this.first > this.last) return;
    const slotsPerRow = device.textures[texture]!.width / 4;
    device.uploadRows(texture, Math.floor(this.first / slotsPerRow), Math.floor(this.last / slotsPerRow));
    this.first = Infinity;
    this.last = -1;
  }
}

export function planesOf(out: Float32Array, m: Float32Array): void {
  for (let plane = 0; plane < 6; plane += 1) {
    const row = plane >> 1;
    const sign = plane & 1 ? -1 : 1;
    const a = m[3]! + sign * m[row]!;
    const b = m[7]! + sign * m[4 + row]!;
    const c = m[11]! + sign * m[8 + row]!;
    const d = m[15]! + sign * m[12 + row]!;
    const scale = 1 / Math.sqrt(a * a + b * b + c * c);
    out[plane * 4] = a * scale;
    out[plane * 4 + 1] = b * scale;
    out[plane * 4 + 2] = c * scale;
    out[plane * 4 + 3] = d * scale;
  }
}

export class Batch {
  readonly #matrices: number;
  readonly #indirect: number;
  readonly #surfaces: number;
  readonly #length: number;
  readonly #slots: Uint32Array;
  readonly #firsts: Int32Array;
  readonly #lengths: Int32Array;
  readonly #centers: Float32Array;
  readonly #rank: Uint32Array;
  readonly #spheres: Float32Array;
  readonly #order: number[] = [];
  readonly #distances: Float64Array;
  readonly #moved = new Dirty();
  readonly #painted = new Dirty();
  readonly #matrixData: Float32Array;
  readonly #surfaceData: Float32Array;
  readonly #drawn: Uint32Array;
  #sortedX = Infinity;
  #sortedY = Infinity;
  #sortedZ = Infinity;
  readonly starts: Int32Array;
  readonly counts: Int32Array;

  constructor(reader: Reader, device: Device) {
    this.#matrices = reader.i32();
    this.#indirect = reader.i32();
    this.#surfaces = reader.i32();
    const all = reader.list(() => ({
      slot: reader.u32(),
      start: reader.i32(),
      count: reader.i32(),
      isShown: reader.u32() === 1,
      center: reader.floats(4),
    }));
    const shown = all.filter(({ isShown }) => isShown);
    this.#length = shown.length;
    this.#slots = Uint32Array.from(shown, ({ slot }) => slot);
    this.#firsts = Int32Array.from(shown, ({ start }) => start);
    this.#lengths = Int32Array.from(shown, ({ count }) => count);
    this.#centers = Float32Array.from(shown.flatMap(({ center }) => [...center]));
    this.#rank = new Uint32Array(all.reduce((highest, { slot }) => Math.max(highest, slot), 0) + 1);
    this.#spheres = new Float32Array(this.#length * 4);
    this.#distances = new Float64Array(this.#length);
    this.starts = new Int32Array(this.#length);
    this.counts = new Int32Array(this.#length);
    const floats = (texture: number) => (texture < 0 ? new Float32Array() : (device.textures[texture]!.data as Float32Array));
    this.#matrixData = floats(this.#matrices);
    this.#surfaceData = floats(this.#surfaces);
    this.#drawn = this.#indirect < 0 ? new Uint32Array() : (device.textures[this.#indirect]!.data as Uint32Array);
    if (this.#matrices < 0) return;
    this.#rankSlots();
    for (let rank = 0; rank < this.#length; rank += 1) {
      const at = this.#slots[rank]! * SLOT_FLOATS;
      this.#placeSphere(rank, this.#matrixData.subarray(at, at + SLOT_FLOATS));
    }
  }

  #rankSlots(): void {
    for (let rank = 0; rank < this.#length; rank += 1) this.#rank[this.#slots[rank]!] = rank;
  }

  #placeSphere(rank: number, m: Float32Array): void {
    const at = rank * 4;
    const centers = this.#centers;
    const x = centers[at]!;
    const y = centers[at + 1]!;
    const z = centers[at + 2]!;
    const spheres = this.#spheres;
    spheres[at] = m[0]! * x + m[4]! * y + m[8]! * z + m[12]!;
    spheres[at + 1] = m[1]! * x + m[5]! * y + m[9]! * z + m[13]!;
    spheres[at + 2] = m[2]! * x + m[6]! * y + m[10]! * z + m[14]!;
    spheres[at + 3] = centers[at + 3]! * maxScale(m);
  }

  place(slot: number, matrix: Float32Array): void {
    this.#matrixData.set(matrix, slot * SLOT_FLOATS);
    this.#placeSphere(this.#rank[slot]!, matrix);
    this.#moved.add(slot);
  }

  paint(slot: number, r: number, g: number, b: number): void {
    const at = slot * SLOT_FLOATS + 4;
    this.#surfaceData[at] = r;
    this.#surfaceData[at + 1] = g;
    this.#surfaceData[at + 2] = b;
    this.#painted.add(slot);
  }

  upload(device: Device): void {
    this.#moved.upload(device, this.#matrices);
    this.#painted.upload(device, this.#surfaces);
  }

  sortFrom(x: number, y: number, z: number): void {
    if (Math.hypot(this.#sortedX - x, this.#sortedY - y, this.#sortedZ - z) < RESORT_DISTANCE) return;
    this.#sortedX = x;
    this.#sortedY = y;
    this.#sortedZ = z;
    const spheres = this.#spheres.slice();
    const centers = this.#centers.slice();
    const slots = this.#slots.slice();
    const firsts = this.#firsts.slice();
    const lengths = this.#lengths.slice();
    const distances = this.#distances;
    const order = this.#order;
    for (let rank = 0; rank < this.#length; rank += 1) {
      const dx = spheres[rank * 4]! - x;
      const dy = spheres[rank * 4 + 1]! - y;
      const dz = spheres[rank * 4 + 2]! - z;
      distances[rank] = dx * dx + dy * dy + dz * dz;
      order[rank] = rank;
    }
    order.sort((a, b) => distances[a]! - distances[b]!);
    for (let rank = 0; rank < order.length; rank += 1) {
      const from = order[rank]!;
      this.#slots[rank] = slots[from]!;
      this.#firsts[rank] = firsts[from]!;
      this.#lengths[rank] = lengths[from]!;
      for (let axis = 0; axis < 4; axis += 1) {
        this.#spheres[rank * 4 + axis] = spheres[from * 4 + axis]!;
        this.#centers[rank * 4 + axis] = centers[from * 4 + axis]!;
      }
    }
    this.#rankSlots();
  }

  select(device: Device, planes: Float32Array): number {
    const spheres = this.#spheres;
    const slots = this.#slots;
    const drawn = this.#drawn;
    const { starts, counts } = this;
    const p0 = planes[0]!, p1 = planes[1]!, p2 = planes[2]!, p3 = planes[3]!;
    const p4 = planes[4]!, p5 = planes[5]!, p6 = planes[6]!, p7 = planes[7]!;
    const p8 = planes[8]!, p9 = planes[9]!, p10 = planes[10]!, p11 = planes[11]!;
    const p12 = planes[12]!, p13 = planes[13]!, p14 = planes[14]!, p15 = planes[15]!;
    const p16 = planes[16]!, p17 = planes[17]!, p18 = planes[18]!, p19 = planes[19]!;
    const p20 = planes[20]!, p21 = planes[21]!, p22 = planes[22]!, p23 = planes[23]!;
    let length = 0;
    let firstChange = -1;
    let lastChange = -1;
    for (let rank = 0; rank < this.#length; rank += 1) {
      const at = rank * 4;
      const x = spheres[at]!;
      const y = spheres[at + 1]!;
      const z = spheres[at + 2]!;
      const reach = -spheres[at + 3]!;
      if (
        p0 * x + p1 * y + p2 * z + p3 < reach ||
        p4 * x + p5 * y + p6 * z + p7 < reach ||
        p8 * x + p9 * y + p10 * z + p11 < reach ||
        p12 * x + p13 * y + p14 * z + p15 < reach ||
        p16 * x + p17 * y + p18 * z + p19 < reach ||
        p20 * x + p21 * y + p22 * z + p23 < reach
      ) {
        continue;
      }
      starts[length] = this.#firsts[rank]!;
      counts[length] = this.#lengths[rank]!;
      const slot = slots[rank]!;
      if (drawn[length] !== slot) {
        drawn[length] = slot;
        if (firstChange < 0) firstChange = length;
        lastChange = length;
      }
      length += 1;
    }
    if (firstChange >= 0) {
      const { width } = device.textures[this.#indirect]!;
      device.uploadRows(this.#indirect, Math.floor(firstChange / width), Math.floor(lastChange / width));
    }
    return length;
  }
}
