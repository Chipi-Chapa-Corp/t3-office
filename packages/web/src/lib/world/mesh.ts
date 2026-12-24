import type * as THREE from "three";
import type { Draft } from "./draft.ts";
import { DEEPEST, grown, MATTE_CODE, type PackedGeometry, packIndex, TO_UNIT } from "./kitFormat.ts";
import { blend, GLOW_CODE, LAMP_CODES } from "./sculptor.ts";
import { type Refined, refineFaces } from "./shadedFaces.ts";
import { VoxelShade } from "./voxelShade.ts";

const NONE = -1;
const SEAM = 1e-6;

const flat: number[] = [];
const unit: number[] = [];
const firstFace: number[] = [];
const nextFace: number[] = [];
const faceAt: number[] = [];
const vertexAt: number[] = [];
const firstTwin: number[] = [];
const nextTwin: number[] = [];
const sums: number[] = [];
const whole: number[] = [];
const isWhole: boolean[] = [];

function mirroredCode(code: number): number {
  if (code === LAMP_CODES.left) return LAMP_CODES.right;
  return code === LAMP_CODES.right ? LAMP_CODES.left : code;
}

const isShaded = (code: number): boolean => code !== GLOW_CODE;

export interface PackedMesh {
  readonly geometry: PackedGeometry;
  readonly startInMain: Refined["startOf"];
  readonly startInHalf: Refined["startOf"];
  readonly firstOfHalf: number;
}

export interface Skin {
  readonly color: number;
  readonly code?: number;
}

interface Buffers {
  readonly spot: Float64Array;
  readonly facing: Float64Array;
  readonly paint: Uint32Array;
  readonly code: Uint8Array;
  readonly index: Uint32Array;
}

const spare: Buffers[] = [];

function takeBuffers(): Buffers {
  return spare.pop() ?? { spot: new Float64Array(768 * 3), facing: new Float64Array(768 * 3), paint: new Uint32Array(768), code: new Uint8Array(768), index: new Uint32Array(1536) };
}

export class Mesh {
  #spot: Float64Array;
  #facing: Float64Array;
  #paint: Uint32Array;
  #code: Uint8Array;
  #index: Uint32Array;
  #count = 0;
  #cornerCount = 0;
  #twinCount = 0;
  #twinCornerCount = 0;

  get cornerCount(): number {
    return this.#cornerCount;
  }

  constructor() {
    const { spot, facing, paint, code, index } = takeBuffers();
    this.#spot = spot;
    this.#facing = facing;
    this.#paint = paint;
    this.#code = code;
    this.#index = index;
  }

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

  add(draft: Draft, local: THREE.Matrix4, world: THREE.Matrix4, turn: THREE.Matrix3, color: number, foot: number | undefined, code: number, smooth: number, skins: readonly Skin[] | null, isCut: boolean): void {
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
      if (isCut) this.#closeSeam(base, smooth);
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

  #closeSeam(from: number, smooth: number): void {
    const lean = Math.sin((smooth * Math.PI) / 360);
    for (let at = from * 3; at < this.#count * 3; at += 3) {
      if (Math.abs(this.#spot[at]!) > SEAM || Math.abs(this.#facing[at]!) > lean) continue;
      const scale = 1 / Math.hypot(this.#facing[at + 1]!, this.#facing[at + 2]!);
      this.#facing[at] = 0;
      this.#facing[at + 1]! *= scale;
      this.#facing[at + 2]! *= scale;
    }
  }

  reflect(half: Mesh): void {
    const [count, cornerCount] = [half.#count, half.#cornerCount];
    this.#reserve(count * 2, cornerCount * 2);
    const [first, twin] = [this.#count, this.#count + count];
    for (const from of [first, twin]) {
      this.#spot.set(half.#spot.subarray(0, count * 3), from * 3);
      this.#facing.set(half.#facing.subarray(0, count * 3), from * 3);
      this.#paint.set(half.#paint.subarray(0, count), from);
      this.#code.set(half.#code.subarray(0, count), from);
    }
    for (let at = twin * 3; at < (twin + count) * 3; at += 3) {
      this.#spot[at]! *= -1;
      this.#facing[at]! *= -1;
    }
    for (let i = 0; i < cornerCount; i += 1) {
      const vertex = half.#index[i]!;
      this.#index[this.#cornerCount + i] = first + vertex;
      this.#index[this.#cornerCount + cornerCount * 2 - 1 - i] = twin + vertex;
    }
    this.#count += count * 2;
    this.#cornerCount += cornerCount * 2;
    this.#twinCount = count;
    this.#twinCornerCount = cornerCount;
    half.#release();
  }

  #release(): void {
    spare.push({ spot: this.#spot, facing: this.#facing, paint: this.#paint, code: this.#code, index: this.#index });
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
      let nx = 0;
      let ny = 0;
      let nz = 0;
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

  #sumSmoothPoints(pointCount: number, limit: number): void {
    const leans = Math.sqrt((1 + Math.max(-1, limit)) / 2) + 1e-9;
    for (let point = 0; point < pointCount; point += 1) {
      let nx = 0;
      let ny = 0;
      let nz = 0;
      for (let near = firstFace[point]!; near !== NONE; near = nextFace[near]!) {
        const face = faceAt[near]! * 3;
        nx += flat[face]!;
        ny += flat[face + 1]!;
        nz += flat[face + 2]!;
      }
      const least = leans * Math.sqrt(nx * nx + ny * ny + nz * nz);
      let isSmooth = true;
      for (let near = firstFace[point]!; near !== NONE && isSmooth; near = nextFace[near]!) {
        const face = faceAt[near]! * 3;
        isSmooth = unit[face]! * nx + unit[face + 1]! * ny + unit[face + 2]! * nz > least;
      }
      whole[point * 3] = nx;
      whole[point * 3 + 1] = ny;
      whole[point * 3 + 2] = nz;
      isWhole[point] = isSmooth;
    }
  }

  #pushSmoothed(draft: Draft, world: THREE.Matrix4, turn: THREE.Matrix3, color: number, code: number, limit: number, skins: readonly Skin[] | null): void {
    const { corners, ends, faceCount, pointCount } = draft;
    this.#sumSmoothPoints(pointCount, limit);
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
        let nx = isWhole[point] ? whole[point * 3]! : 0;
        let ny = isWhole[point] ? whole[point * 3 + 1]! : 0;
        let nz = isWhole[point] ? whole[point * 3 + 2]! : 0;
        for (let near = isWhole[point] ? NONE : firstFace[point]!; near !== NONE; near = nextFace[near]!) {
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

  #refine(shade: VoxelShade, faces: Uint32Array): Refined {
    return refineFaces(faces, {
      shade,
      spot: () => this.#spot,
      facing: () => this.#facing,
      isShaded: (vertex) => isShaded(this.#code[vertex]!),
      halfway: (a, b) => this.#halfway(a, b),
    });
  }

  #halfway(a: number, b: number): number {
    this.#reserve(1, 0);
    const made = this.#count;
    const [spot, facing] = [this.#spot, this.#facing];
    const sum = [0, 1, 2].map((axis) => facing[a * 3 + axis]! + facing[b * 3 + axis]!) as [number, number, number];
    const scale = 1 / (Math.hypot(...sum) || 1);
    for (let axis = 0; axis < 3; axis += 1) {
      spot[made * 3 + axis] = Math.round((Math.round(spot[a * 3 + axis]! * TO_UNIT) + Math.round(spot[b * 3 + axis]! * TO_UNIT)) / 2) / TO_UNIT;
      facing[made * 3 + axis] = sum[axis]! * scale;
    }
    this.#paint[made] = blend(this.#paint[a]!, this.#paint[b]!, 0.5);
    this.#code[made] = this.#code[a]!;
    this.#count = made + 1;
    return made;
  }

  pack(reach: number, isFine: boolean): PackedMesh {
    const shade = reach > 0 ? new VoxelShade(this.#spot, this.#count, this.#index, this.#cornerCount, this.#twinCornerCount, reach) : null;
    const halfCorner = this.#cornerCount - this.#twinCornerCount * 2;
    const halfVertex = this.#count - this.#twinCount * 2;
    const refine = (faces: Uint32Array): Refined => (shade && isFine ? this.#refine(shade, faces) : { corners: faces, startOf: (corner) => corner });
    const [mainFaces, halfFaces] = [this.#index.slice(0, halfCorner), this.#index.slice(halfCorner, halfCorner + this.#twinCornerCount)];
    this.#count -= this.#twinCount;
    const half = refine(halfFaces);
    const halfEnd = this.#count;
    const main = refine(mainFaces);
    const firstTwin = this.#count;
    const count = firstTwin + (halfEnd - halfVertex);
    const [spot, facing, paint, code] = [this.#spot, this.#facing, this.#paint, this.#code];
    const position = new Int16Array(count * 4);
    const normal = new Int8Array(count * 4);
    const tone = new Uint8Array(count * 4);
    for (let vertex = 0; vertex < firstTwin; vertex += 1) {
      const at = vertex * 3;
      const to = vertex * 4;
      const x = spot[at]!;
      const y = spot[at + 1]!;
      const z = spot[at + 2]!;
      const nx = facing[at]!;
      const ny = facing[at + 1]!;
      const nz = facing[at + 2]!;
      position[to] = Math.round(x * TO_UNIT);
      position[to + 1] = Math.round(z * TO_UNIT);
      position[to + 2] = Math.round(-y * TO_UNIT);
      normal[to] = Math.round(nx * 127);
      normal[to + 1] = Math.round(nz * 127);
      normal[to + 2] = Math.round(-ny * 127);
      if (shade && isShaded(code[vertex]!)) position[to + 3] = Math.round(DEEPEST * (1 - shade.openness(x, y, z, nx, ny, nz)));
      const color = paint[vertex]!;
      tone[to] = color >> 16;
      tone[to + 1] = (color >> 8) & 255;
      tone[to + 2] = color & 255;
      tone[to + 3] = code[vertex]!;
    }
    for (const part of [position, normal, tone]) part.copyWithin(firstTwin * 4, halfVertex * 4, halfEnd * 4);
    for (let at = firstTwin * 4; at < count * 4; at += 4) {
      position[at]! *= -1;
      normal[at]! *= -1;
      tone[at + 3] = mirroredCode(tone[at + 3]!);
    }
    const corners = new Uint32Array(main.corners.length + half.corners.length * 2);
    corners.set(main.corners);
    corners.set(half.corners, main.corners.length);
    half.corners.forEach((vertex, i) => (corners[corners.length - 1 - i] = vertex - halfVertex + firstTwin));
    this.#release();
    return { geometry: { position, normal, tone, index: packIndex(corners, count) }, startInMain: main.startOf, startInHalf: half.startOf, firstOfHalf: main.corners.length };
  }
}
