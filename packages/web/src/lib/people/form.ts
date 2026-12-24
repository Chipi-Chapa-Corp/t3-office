import { type Vec, cross, unit } from "../world/sculptor.ts";

export const FIGURE_UNIT = 2;
const CREASE = 0.55;
const FIRST_VERTICES = 18_000;
const PACKED = 32767 / FIGURE_UNIT;

export const BONES = [
  "body", "spine", "head", "leftArm", "rightArm", "leftElbow", "rightElbow", "leftLeg", "rightLeg",
  "leftKnee", "rightKnee", "leftAnkle", "rightAnkle", "skirtFront", "skirtBack", "mouth", "gaze", "lashes", "smile", "leftFingers", "rightFingers",
  "leftThumb", "rightThumb", "leftWrist", "rightWrist", "leftSkirt", "rightSkirt",
] as const;
export type Bone = (typeof BONES)[number];
export type Bind<B extends string = Bone> = readonly [B, B, number];

export const FABRICS = ["skin", "cloth", "hair", "knit", "denim", "stripes", "check", "dots", "gloss", "glow"] as const;
export type Fabric = (typeof FABRICS)[number];
export const ACCENTS_FROM = 16;

export interface PackedFigure {
  readonly position: Int16Array<ArrayBuffer>;
  readonly normal: Int8Array<ArrayBuffer>;
  readonly tone: Uint8Array<ArrayBuffer>;
  readonly skin: Uint8Array<ArrayBuffer>;
  readonly cloth: Int16Array<ArrayBuffer>;
  readonly index: Uint16Array<ArrayBuffer>;
}

export type Ring = readonly Vec[];

export interface Sheet<B extends string = Bone> {
  readonly rings: readonly Ring[];
  readonly color: number | readonly number[] | ((ring: number, column: number) => number);
  readonly fabric?: Fabric;
  readonly accent?: 0 | 1;
  readonly bind: Bind<B> | ((point: Vec) => Bind<B>);
  readonly isOpen?: boolean;
}

export interface Mesh<B extends string> {
  readonly points: readonly Vec[];
  readonly normals: readonly Vec[];
  readonly binds: readonly Bind<B>[];
  readonly cloth: readonly (readonly [across: number, along: number])[];
  readonly triangles: readonly number[];
}

export function rigid<B extends string>(bone: B): Bind<B> {
  return [bone, bone, 0];
}

function subtract(a: Vec, b: Vec): Vec {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}

function centerOf(ring: Ring): Vec {
  let [x, y, z] = [0, 0, 0];
  for (const point of ring) {
    x += point[0];
    y += point[1];
    z += point[2];
  }
  return [x / ring.length, y / ring.length, z / ring.length];
}

export class Form<B extends string = Bone> {
  readonly #codes: ReadonlyMap<B, number>;
  #position = new Int16Array(FIRST_VERTICES * 4);
  #normal = new Int8Array(FIRST_VERTICES * 4);
  #tone = new Uint8Array(FIRST_VERTICES * 4);
  #skin = new Uint8Array(FIRST_VERTICES * 4);
  #cloth = new Int16Array(FIRST_VERTICES * 2);
  #index = new Uint16Array(FIRST_VERTICES * 6);
  #shape: ((point: Vec) => Vec) | null = null;
  #isCovered: ((point: Vec) => boolean) | null = null;
  #vertices = 0;
  #indices = 0;

  constructor(bones: readonly B[]) {
    this.#codes = new Map(bones.map((bone, code) => [bone, code]));
  }

  shaped(shape: (point: Vec) => Vec, work: () => void): void {
    this.#shape = shape;
    work();
    this.#shape = null;
  }

  covered(isCovered: (point: Vec) => boolean, work: () => void): void {
    this.#isCovered = isCovered;
    work();
    this.#isCovered = null;
  }

  sheet({ rings: drawn, color, fabric = "cloth", accent = 0, bind, isOpen = false }: Sheet<B>): void {
    const shape = this.#shape;
    const rings = shape ? drawn.map((ring) => ring.map(shape)) : drawn;
    const columns = rings[0]!.length;
    const spans = isOpen ? columns - 1 : columns;
    const bands = rings.length - 1;
    const { faces, facing } = measureFaces(rings, spans);
    const widest = Math.max(...rings.map((ring) => girth(ring, isOpen)));
    const code = FABRICS.indexOf(fabric) + accent * ACCENTS_FROM;
    let along = 0;
    let previous = 0;
    this.#makeRoom(rings.length * 2 * (spans + 1), bands * spans * 6);
    const emit = (ring: number, firstBand: number, lastBand: number): number => {
      const start = this.#vertices;
      for (let column = 0; column <= spans; column += 1) {
        const point = rings[ring]![column % columns]!;
        let [x, y, z] = [0, 0, 0];
        for (let band = firstBand; band <= lastBand; band += 1) {
          for (let side = column - 1; side <= column; side += 1) {
            if (isOpen && (side < 0 || side >= spans)) continue;
            const face = (band * spans + ((side + spans) % spans)) * 3;
            x += faces[face]!;
            y += faces[face + 1]!;
            z += faces[face + 2]!;
          }
        }
        const length = (Math.sqrt(x * x + y * y + z * z) || 1) * facing;
        const hue = typeof color === "number" ? color : typeof color === "function" ? color(ring, column % columns) : color[lastBand]!;
        this.#put(point, [x / length, y / length, z / length], hue, code, typeof bind === "function" ? bind(point) : bind, (column / spans) * widest, along);
      }
      return start;
    };
    for (let ring = 0; ring <= bands; ring += 1) {
      if (ring > 0) along += distance(rings[ring]![0]!, rings[ring - 1]![0]!);
      const isSplit = ring > 0 && ring < bands && (isRepainted(color, ring) || isCreased(faces, spans, ring));
      const [below, above] = [Math.max(0, ring - 1), Math.min(bands - 1, ring)];
      const lower = emit(ring, below, isSplit ? below : above);
      if (ring > 0) this.#weave(previous, lower, spans, facing, rings[ring - 1]!, rings[ring]!);
      previous = isSplit ? emit(ring, above, above) : lower;
    }
  }

  weld({ points, normals, binds, cloth, triangles }: Mesh<B>, fabric: Fabric, colorAt: (vertex: number) => number): void {
    const start = this.#vertices;
    this.#makeRoom(points.length, triangles.length);
    points.forEach((point, i) => this.#put(point, normals[i]!, colorAt(i), FABRICS.indexOf(fabric), binds[i]!, ...cloth[i]!));
    for (let corner = 0; corner < triangles.length; corner += 3) this.#triangle(start + triangles[corner]!, start + triangles[corner + 1]!, start + triangles[corner + 2]!);
  }

  tube(path: readonly Vec[], radii: readonly number[], sides: number, look: Omit<Sheet<B>, "rings">, flat = 1, outward?: readonly Vec[]): void {
    this.sheet({ ...look, rings: tubeRings(path, radii, sides, flat, outward) });
  }

  ball(center: Vec, radius: Vec, rings: number, sides: number, look: Omit<Sheet<B>, "rings">, swell: (n: Vec) => number = () => 1): void {
    const rows = Array.from({ length: rings + 1 }, (_, i) => {
      const up = -Math.cos((i / rings) * Math.PI);
      const flat = Math.sqrt(Math.max(0, 1 - up * up));
      return Array.from({ length: sides }, (_side, j): Vec => {
        const turn = (j / sides) * Math.PI * 2;
        const n: Vec = [Math.sin(turn) * flat, up, Math.cos(turn) * flat];
        const k = swell(n);
        return [center[0] + n[0] * radius[0] * k, center[1] + n[1] * radius[1] * k, center[2] + n[2] * radius[2] * k];
      });
    });
    this.sheet({ ...look, rings: rows });
  }

  build(): PackedFigure {
    return {
      position: this.#position.slice(0, this.#vertices * 4),
      normal: this.#normal.slice(0, this.#vertices * 4),
      tone: this.#tone.slice(0, this.#vertices * 4),
      skin: this.#skin.slice(0, this.#vertices * 4),
      cloth: this.#cloth.slice(0, this.#vertices * 2),
      index: this.#index.slice(0, this.#indices),
    };
  }

  #put(point: Vec, normal: Vec, hue: number, code: number, [from, to, share]: Bind<B>, across: number, along: number): void {
    const at = this.#vertices * 4;
    for (let axis = 0; axis < 3; axis += 1) {
      this.#position[at + axis] = Math.round(point[axis]! * PACKED);
      this.#normal[at + axis] = Math.round(normal[axis]! * 127);
      this.#tone[at + axis] = (hue >> (16 - axis * 8)) & 255;
    }
    this.#tone[at + 3] = code;
    this.#skin[at] = this.#codes.get(from)!;
    this.#skin[at + 1] = this.#codes.get(to)!;
    this.#skin[at + 2] = Math.round(share * 255);
    this.#cloth[at / 2] = Math.round(across * PACKED);
    this.#cloth[at / 2 + 1] = Math.round(along * PACKED);
    this.#vertices += 1;
  }

  #makeRoom(vertices: number, indices: number): void {
    if (this.#vertices + vertices > this.#position.length / 4) {
      const capacity = (this.#vertices + vertices) * 2;
      this.#position = widen(this.#position, new Int16Array(capacity * 4));
      this.#normal = widen(this.#normal, new Int8Array(capacity * 4));
      this.#tone = widen(this.#tone, new Uint8Array(capacity * 4));
      this.#skin = widen(this.#skin, new Uint8Array(capacity * 4));
      this.#cloth = widen(this.#cloth, new Int16Array(capacity * 2));
    }
    if (this.#indices + indices > this.#index.length) this.#index = widen(this.#index, new Uint16Array((this.#indices + indices) * 2));
  }

  #triangle(a: number, b: number, c: number): void {
    this.#index[this.#indices] = a;
    this.#index[this.#indices + 1] = b;
    this.#index[this.#indices + 2] = c;
    this.#indices += 3;
  }

  #weave(lower: number, upper: number, spans: number, facing: number, below: Ring, above: Ring): void {
    const isPoint = (ring: Ring, span: number) => distance(ring[span]!, ring[(span + 1) % ring.length]!) < 1e-5;
    const [isLowCovered, isHighCovered] = [below, above].map((ring) => ring.map((point) => this.#isCovered?.(point) ?? false)) as [boolean[], boolean[]];
    for (let span = 0; span < spans; span += 1) {
      const [a, b, c, d] = [lower + span, lower + span + 1, upper + span + 1, upper + span];
      const next = (span + 1) % below.length;
      const isDiagonalCovered = isLowCovered[span]! && isHighCovered[next]!;
      if (!isPoint(below, span) && !(isDiagonalCovered && isLowCovered[next]!)) this.#triangle(a, facing > 0 ? b : c, facing > 0 ? c : b);
      if (!isPoint(above, span) && !(isDiagonalCovered && isHighCovered[span]!)) this.#triangle(a, facing > 0 ? c : d, facing > 0 ? d : c);
    }
  }
}

function widen<T extends { set(from: T): void }>(from: T, to: T): T {
  to.set(from);
  return to;
}

function distance(a: Vec, b: Vec): number {
  const [x, y, z] = [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  return Math.sqrt(x * x + y * y + z * z);
}

function girth(ring: Ring, isOpen: boolean): number {
  let total = 0;
  for (let i = isOpen ? 1 : 0; i < ring.length; i += 1) total += distance(ring[i]!, ring.at(i - 1)!);
  return total;
}

function measureFaces(rings: readonly Ring[], spans: number): { readonly faces: Float64Array; readonly facing: 1 | -1 } {
  const bands = rings.length - 1;
  const faces = new Float64Array(bands * spans * 3);
  const centers = rings.map(centerOf);
  let outward = 0;
  for (let band = 0; band < bands; band += 1) {
    const [below, above] = [rings[band]!, rings[band + 1]!];
    const [low, high] = [centers[band]!, centers[band + 1]!];
    for (let span = 0; span < spans; span += 1) {
      const next = (span + 1) % below.length;
      const [a, b, c, d] = [below[span]!, below[next]!, above[next]!, above[span]!];
      const [px, py, pz, qx, qy, qz] = [c[0] - a[0], c[1] - a[1], c[2] - a[2], d[0] - b[0], d[1] - b[1], d[2] - b[2]];
      const [x, y, z] = [py * qz - pz * qy, pz * qx - px * qz, px * qy - py * qx];
      const at = (band * spans + span) * 3;
      faces[at] = x;
      faces[at + 1] = y;
      faces[at + 2] = z;
      outward +=
        x * ((a[0] + b[0] + c[0] + d[0]) / 4 - (low[0] + high[0]) / 2) +
        y * ((a[1] + b[1] + c[1] + d[1]) / 4 - (low[1] + high[1]) / 2) +
        z * ((a[2] + b[2] + c[2] + d[2]) / 4 - (low[2] + high[2]) / 2);
    }
  }
  return { faces, facing: outward < 0 ? -1 : 1 };
}

function isRepainted(color: Sheet["color"], ring: number): boolean {
  return typeof color === "object" && color[ring - 1] !== color[ring];
}

function isCreased(faces: Float64Array, spans: number, ring: number): boolean {
  let agreement = 0;
  for (let span = 0; span < spans; span += 1) {
    const [a, b] = [((ring - 1) * spans + span) * 3, (ring * spans + span) * 3];
    const [ax, ay, az, bx, by, bz] = [faces[a]!, faces[a + 1]!, faces[a + 2]!, faces[b]!, faces[b + 1]!, faces[b + 2]!];
    agreement += (ax * bx + ay * by + az * bz) / (Math.sqrt((ax * ax + ay * ay + az * az) * (bx * bx + by * by + bz * bz)) || 1);
  }
  return agreement / spans < CREASE;
}

export function tubeRings(path: readonly Vec[], radii: readonly number[], sides: number, flat = 1, outward?: readonly Vec[]): Ring[] {
  const rings = path.map((point, i): Ring => {
    const tangent = unit(subtract(path[Math.min(i + 1, path.length - 1)]!, path[Math.max(i - 1, 0)]!));
    const guide: Vec = outward ? outward[i]! : Math.abs(tangent[2]) < 0.9 ? [0, 0, 1] : [0, 1, 0];
    const across = unit(cross(tangent, guide));
    const normal = unit(cross(across, tangent));
    const r = radii[i]!;
    return Array.from({ length: sides }, (_, j): Vec => {
      const turn = (j / sides) * Math.PI * 2;
      const [x, y] = [Math.cos(turn) * r, Math.sin(turn) * r * flat];
      return [point[0] + across[0] * x + normal[0] * y, point[1] + across[1] * x + normal[1] * y, point[2] + across[2] * x + normal[2] * y];
    });
  });
  return [collapse(rings[0]!), ...rings, collapse(rings.at(-1)!)];
}

export function collapse(ring: Ring): Ring {
  const center = centerOf(ring);
  return ring.map(() => center);
}

export function smooth(from: number, to: number, value: number): number {
  const t = Math.min(1, Math.max(0, (value - from) / (to - from)));
  return t * t * (3 - 2 * t);
}

export function trace(points: readonly Vec[]): (share: number) => Vec {
  const at = profile(points.map((point, i) => [i / (points.length - 1), ...point]));
  return (share) => at(share) as [number, number, number];
}

export function profile(rows: readonly (readonly number[])[]): (key: number) => number[] {
  const last = rows.length - 1;
  const slopes = rows.map((row, i) => {
    const [before, after] = [rows[Math.max(0, i - 1)]!, rows[Math.min(last, i + 1)]!];
    return row.map((_, k) => (after[k]! - before[k]!) / (after[0]! - before[0]!));
  });
  return (key) => {
    const held = Math.min(rows[last]![0]!, Math.max(rows[0]![0]!, key));
    let at = 0;
    while (at < last - 1 && rows[at + 1]![0]! <= held) at += 1;
    const [low, high, leaving, arriving] = [rows[at]!, rows[at + 1]!, slopes[at]!, slopes[at + 1]!];
    const span = high[0]! - low[0]!;
    const t = (held - low[0]!) / span;
    const rest = 1 - t;
    const result = new Array<number>(low.length - 1);
    for (let k = 1; k < low.length; k += 1) {
      result[k - 1] = low[k]! * (1 + 2 * t) * rest * rest + high[k]! * t * t * (3 - 2 * t) + span * t * rest * (leaving[k]! * rest - arriving[k]! * t);
    }
    return result;
  };
}
