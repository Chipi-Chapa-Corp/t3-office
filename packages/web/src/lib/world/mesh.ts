import type * as THREE from "three";
import type { Draft } from "./draft.ts";
import { grown, MATTE_CODE, type PackedGeometry, TO_UNIT } from "./kitFormat.ts";
import { blend, GLOW_CODE } from "./sculptor.ts";
import { VoxelShade } from "./voxelShade.ts";

const AMBIENT = 0.42;
const OPEN_ENOUGH = 1.25;
const BLUE_LIFT = 0.1;
const LUT_SIZE = 4096;
const NONE = -1;

const LINEAR = Float64Array.from({ length: 256 }, (_, channel) => {
  const c = channel / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
});
const DISPLAY = Uint8Array.from({ length: LUT_SIZE + 1 }, (_, i) => {
  const value = i / LUT_SIZE;
  return Math.round((value <= 0.0031308 ? value * 12.92 : 1.055 * value ** (1 / 2.4) - 0.055) * 255);
});

const flat: number[] = [];
const unit: number[] = [];
const firstFace: number[] = [];
const nextFace: number[] = [];
const faceAt: number[] = [];
const vertexAt: number[] = [];
const firstTwin: number[] = [];
const nextTwin: number[] = [];
const sums: number[] = [];
let slots = new Int32Array(1 << 14);
let placedAs = new Int32Array(1 << 13);

export interface Skin {
  readonly color: number;
  readonly code?: number;
}

export class Mesh {
  #spot = new Float64Array(768 * 3);
  #facing = new Float64Array(768 * 3);
  #paint = new Uint32Array(768);
  #code = new Uint8Array(768);
  #index = new Uint32Array(1536);
  #count = 0;
  #cornerCount = 0;

  #reserve(vertices: number, corners: number): void {
    if (this.#count + vertices > this.#paint.length) {
      const size = Math.max(this.#paint.length * 2, this.#count + vertices);
      this.#spot = grown(this.#spot, new Float64Array(size * 3));
      this.#facing = grown(this.#facing, new Float64Array(size * 3));
      this.#paint = grown(this.#paint, new Uint32Array(size));
      this.#code = grown(this.#code, new Uint8Array(size));
    }
    if (this.#cornerCount + corners > this.#index.length) {
      this.#index = grown(this.#index, new Uint32Array(Math.max(this.#index.length * 2, this.#cornerCount + corners)));
    }
  }

  add(draft: Draft, local: THREE.Matrix4, world: THREE.Matrix4, turn: THREE.Matrix3, color: number, foot: number | undefined, code: number, smooth: number, skins: readonly Skin[] | null): void {
    const { corners, ends, faceCount } = draft;
    const cornerCount = ends[faceCount - 1]!;
    this.#reserve(draft.hasNormals ? draft.pointCount : cornerCount, cornerCount * 3);
    const base = this.#count;
    if (draft.hasNormals) {
      for (let point = 0; point < draft.pointCount; point += 1) this.#push(draft, point, draft.normals, point * 3, world, turn, color, code);
      if (foot !== undefined) this.#fade(draft, local, base, null, foot, color);
      for (let i = 0; i < cornerCount; i += 1) vertexAt[i] = base + corners[i]!;
    } else {
      this.#measureFaces(draft);
      this.#pushSmoothed(draft, world, turn, color, code, Math.cos((smooth * Math.PI) / 180), skins);
      if (foot !== undefined) this.#fade(draft, local, base, vertexAt, foot, color);
    }
    const index = this.#index;
    let to = this.#cornerCount;
    for (let face = 0, start = 0; face < faceCount; face += 1) {
      const end = ends[face]!;
      for (let k = start + 2; k < end; k += 1) {
        index[to] = vertexAt[start]!;
        index[to + 1] = vertexAt[k - 1]!;
        index[to + 2] = vertexAt[k]!;
        to += 3;
      }
      start = end;
    }
    this.#cornerCount = to;
  }

  #push({ points }: Draft, point: number, normals: readonly number[], normal: number, world: THREE.Matrix4, turn: THREE.Matrix3, color: number, code: number): number {
    const id = this.#count;
    const at = id * 3;
    const w = world.elements;
    const x = points[point * 3]!;
    const y = points[point * 3 + 1]!;
    const z = points[point * 3 + 2]!;
    this.#spot[at] = w[0] * x + w[4] * y + w[8] * z + w[12];
    this.#spot[at + 1] = w[1] * x + w[5] * y + w[9] * z + w[13];
    this.#spot[at + 2] = w[2] * x + w[6] * y + w[10] * z + w[14];
    const t = turn.elements;
    const a = normals[normal]!;
    const b = normals[normal + 1]!;
    const c = normals[normal + 2]!;
    const nx = t[0] * a + t[3] * b + t[6] * c;
    const ny = t[1] * a + t[4] * b + t[7] * c;
    const nz = t[2] * a + t[5] * b + t[8] * c;
    const scale = 1 / (Math.sqrt(nx * nx + ny * ny + nz * nz) || 1);
    this.#facing[at] = nx * scale;
    this.#facing[at + 1] = ny * scale;
    this.#facing[at + 2] = nz * scale;
    this.#paint[id] = color;
    this.#code[id] = code;
    this.#count = id + 1;
    return id;
  }

  #measureFaces({ points, corners, ends, faceCount, pointCount }: Draft): void {
    for (let point = 0; point < pointCount; point += 1) firstFace[point] = NONE;
    for (let face = faceCount - 1; face >= 0; face -= 1) {
      const start = face === 0 ? 0 : ends[face - 1]!;
      const end = ends[face]!;
      let [nx, ny, nz] = [0, 0, 0];
      for (let i = start; i < end; i += 1) {
        const a = corners[i]! * 3;
        const b = corners[i + 1 === end ? start : i + 1]! * 3;
        const ax = points[a]!;
        const ay = points[a + 1]!;
        const az = points[a + 2]!;
        const bx = points[b]!;
        const by = points[b + 1]!;
        const bz = points[b + 2]!;
        nx += (ay - by) * (az + bz);
        ny += (az - bz) * (ax + bx);
        nz += (ax - bx) * (ay + by);
        const point = corners[i]!;
        nextFace[i] = firstFace[point]!;
        firstFace[point] = i;
        faceAt[i] = face;
      }
      const scale = 1 / (Math.sqrt(nx * nx + ny * ny + nz * nz) || 1);
      const at = face * 3;
      flat[at] = nx;
      flat[at + 1] = ny;
      flat[at + 2] = nz;
      unit[at] = nx * scale;
      unit[at + 1] = ny * scale;
      unit[at + 2] = nz * scale;
    }
  }

  #pushSmoothed(draft: Draft, world: THREE.Matrix4, turn: THREE.Matrix3, color: number, code: number, limit: number, skins: readonly Skin[] | null): void {
    const { corners, ends, faceCount, pointCount } = draft;
    for (let point = 0; point < pointCount; point += 1) firstTwin[point] = NONE;
    const base = this.#count;
    for (let face = 0, start = 0; face < faceCount; face += 1) {
      const end = ends[face]!;
      const ux = unit[face * 3]!;
      const uy = unit[face * 3 + 1]!;
      const uz = unit[face * 3 + 2]!;
      const faceColor = skins ? skins[face]!.color : color;
      const faceCode = skins ? (skins[face]!.code ?? MATTE_CODE) : code;
      for (let i = start; i < end; i += 1) {
        const point = corners[i]!;
        let [nx, ny, nz] = [0, 0, 0];
        for (let near = firstFace[point]!; near !== NONE; near = nextFace[near]!) {
          const other = faceAt[near]! * 3;
          if (unit[other]! * ux + unit[other + 1]! * uy + unit[other + 2]! * uz < limit) continue;
          nx += flat[other]!;
          ny += flat[other + 1]!;
          nz += flat[other + 2]!;
        }
        let twin = firstTwin[point]!;
        while (twin !== NONE && (sums[twin * 3] !== nx || sums[twin * 3 + 1] !== ny || sums[twin * 3 + 2] !== nz || this.#paint[base + twin] !== faceColor || this.#code[base + twin] !== faceCode)) twin = nextTwin[twin]!;
        if (twin === NONE) {
          twin = this.#count - base;
          sums[twin * 3] = nx;
          sums[twin * 3 + 1] = ny;
          sums[twin * 3 + 2] = nz;
          nextTwin[twin] = firstTwin[point]!;
          firstTwin[point] = twin;
          this.#push(draft, point, sums, twin * 3, world, turn, faceColor, faceCode);
        }
        vertexAt[i] = base + twin;
      }
      start = end;
    }
  }

  #fade({ points, corners, ends, faceCount, pointCount }: Draft, local: THREE.Matrix4, base: number, vertexOf: readonly number[] | null, foot: number, color: number): void {
    const m = local.elements;
    const heightOf = (point: number) => m[2] * points[point * 3]! + m[6] * points[point * 3 + 1]! + m[10] * points[point * 3 + 2]! + m[14];
    let low = Infinity;
    let high = -Infinity;
    for (let point = 0; point < pointCount; point += 1) {
      const height = heightOf(point);
      if (height < low) low = height;
      if (height > high) high = height;
    }
    const span = Math.max(1e-5, high - low);
    const count = vertexOf ? ends[faceCount - 1]! : pointCount;
    for (let i = 0; i < count; i += 1) {
      this.#paint[vertexOf ? vertexOf[i]! : base + i] = blend(foot, color, (heightOf(vertexOf ? corners[i]! : i) - low) / span);
    }
  }

  pack(reach: number): PackedGeometry {
    const [spot, facing, paints, codes, index] = [this.#spot, this.#facing, this.#paint, this.#code, this.#index];
    const shade = reach > 0 ? new VoxelShade(spot, this.#count, index, this.#cornerCount, reach) : null;
    let size = 1024;
    while (size < this.#count * 2) size *= 2;
    if (slots.length < size) slots = new Int32Array(size);
    slots.fill(NONE, 0, size);
    if (placedAs.length < this.#count) placedAs = new Int32Array(this.#count * 2);
    placedAs.fill(NONE, 0, this.#count);
    const position = new Int16Array(this.#count * 4);
    const normal = new Int8Array(this.#count * 4);
    const tone = new Uint8Array(this.#count * 4);
    const source = new Uint32Array(this.#count);
    let used = 0;
    for (let i = 0; i < this.#cornerCount; i += 1) {
      const vertex = index[i]!;
      if (placedAs[vertex] !== NONE) continue;
      const at = vertex * 3;
      const x = Math.round(spot[at]! * TO_UNIT);
      const y = Math.round(spot[at + 2]! * TO_UNIT);
      const z = Math.round(-spot[at + 1]! * TO_UNIT);
      const nx = Math.round(facing[at]! * 127);
      const ny = Math.round(facing[at + 2]! * 127);
      const nz = Math.round(-facing[at + 1]! * 127);
      const color = paints[vertex]!;
      const code = codes[vertex]!;
      let slot = Math.imul(Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z, 83492791) ^ Math.imul(nx * 65536 + ny * 256 + nz, 1640531527), 0x9e3779b1) >>> 7;
      slot &= size - 1;
      let id = slots[slot]!;
      while (id !== NONE) {
        const p = id * 4;
        if (position[p] === x && position[p + 1] === y && position[p + 2] === z && normal[p] === nx && normal[p + 1] === ny && normal[p + 2] === nz && paints[source[id]!] === color && codes[source[id]!] === code) break;
        slot = (slot + 1) & (size - 1);
        id = slots[slot]!;
      }
      if (id === NONE) {
        id = used;
        used += 1;
        slots[slot] = id;
        source[id] = vertex;
        const p = id * 4;
        position[p] = x;
        position[p + 1] = y;
        position[p + 2] = z;
        normal[p] = nx;
        normal[p + 1] = ny;
        normal[p + 2] = nz;
        const light =
          shade && code !== GLOW_CODE
            ? AMBIENT + (1 - AMBIENT) * Math.min(1, shade.openness(spot[at]!, spot[at + 1]!, spot[at + 2]!, facing[at]!, facing[at + 1]!, facing[at + 2]!) * OPEN_ENOUGH)
            : 1;
        tone[p] = DISPLAY[Math.round(LINEAR[color >> 16]! * light * LUT_SIZE)]!;
        tone[p + 1] = DISPLAY[Math.round(LINEAR[(color >> 8) & 255]! * light * LUT_SIZE)]!;
        tone[p + 2] = DISPLAY[Math.round(LINEAR[color & 255]! * (light * (1 - BLUE_LIFT) + BLUE_LIFT) * LUT_SIZE)]!;
        tone[p + 3] = code;
      }
      placedAs[vertex] = id;
    }
    const packed = used < 65536 ? new Uint16Array(this.#cornerCount) : new Uint32Array(this.#cornerCount);
    for (let i = 0; i < packed.length; i += 1) packed[i] = placedAs[index[i]!]!;
    return { position: position.slice(0, used * 4), normal: normal.slice(0, used * 4), tone: tone.slice(0, used * 4), index: packed };
  }
}
