import * as THREE from "three";
import { KIT_UNIT, MATTE_CODE, type PackedGeometry, packGeometry } from "./kitFormat.ts";
import { seeded } from "./random.ts";
import { blend, GLOW_CODE, PAINT_CODE, type Vec } from "./sculptor.ts";

const TAU = Math.PI * 2;
const GLASS_CODE = 100;
const GLASS_SHADES = 90;
const GOLDEN = 2.399963;
const OCCLUSION_RAYS = Array.from({ length: 14 }, (_, i): Vec => {
  const flat = Math.sqrt((i + 0.5) / 14);
  return [Math.cos(i * GOLDEN) * flat, Math.sin(i * GOLDEN) * flat, Math.sqrt(1 - flat * flat)];
});
const OCCLUSION_STEPS = 6;
const GROUND_OCCLUSION = 0.65;

export interface Finish {
  readonly foot?: number;
  readonly glow?: boolean;
  readonly paint?: boolean;
  readonly glass?: boolean;
  readonly sway?: number;
  readonly smooth?: number;
  readonly turn?: Vec;
  readonly code?: number;
}

export interface Skin {
  readonly color: number;
  readonly code?: number;
}

interface Corner {
  readonly point: THREE.Vector3;
  readonly normal: THREE.Vector3;
  readonly color: number;
  readonly code: number;
}

const STROKES: Record<string, readonly (readonly (readonly [number, number])[])[]> = {
  "3": [[[0, 0.92], [0.3, 1], [0.52, 0.86], [0.5, 0.62], [0.22, 0.53], [0.52, 0.42], [0.54, 0.14], [0.3, 0], [0, 0.1]]],
  A: [[[0, 0], [0.3, 1], [0.6, 0]], [[0.12, 0.34], [0.48, 0.34]]],
  B: [[[0, 0], [0, 1], [0.34, 1], [0.5, 0.88], [0.5, 0.64], [0.34, 0.53], [0, 0.53]], [[0.34, 0.53], [0.56, 0.4], [0.56, 0.12], [0.36, 0], [0, 0]]],
  C: [[[0.58, 0.84], [0.32, 1], [0.05, 0.8], [0, 0.5], [0.05, 0.2], [0.32, 0], [0.58, 0.16]]],
  D: [[[0, 0], [0, 1], [0.3, 1], [0.56, 0.74], [0.56, 0.26], [0.3, 0], [0, 0]]],
  E: [[[0.5, 1], [0, 1], [0, 0], [0.5, 0]], [[0, 0.52], [0.42, 0.52]]],
  F: [[[0.5, 1], [0, 1], [0, 0]], [[0, 0.52], [0.42, 0.52]]],
  I: [[[0.1, 0], [0.1, 1]]],
  K: [[[0, 0], [0, 1]], [[0.52, 1], [0, 0.42]], [[0.18, 0.62], [0.56, 0]]],
  O: [[[0.3, 1], [0.06, 0.82], [0, 0.5], [0.06, 0.18], [0.3, 0], [0.54, 0.18], [0.6, 0.5], [0.54, 0.82], [0.3, 1]]],
  R: [[[0, 0], [0, 1], [0.36, 1], [0.54, 0.86], [0.54, 0.64], [0.36, 0.5], [0, 0.5]], [[0.3, 0.5], [0.58, 0]]],
  S: [[[0.54, 0.88], [0.3, 1], [0.04, 0.84], [0.08, 0.6], [0.46, 0.42], [0.54, 0.16], [0.28, 0], [0, 0.12]]],
  T: [[[0, 1], [0.6, 1]], [[0.3, 1], [0.3, 0]]],
  Y: [[[0, 1], [0.3, 0.5], [0.6, 1]], [[0.3, 0.5], [0.3, 0]]],
};

const LINEAR = Array.from({ length: 256 }, (_, channel) => {
  const c = channel / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
});

function toDisplay(value: number): number {
  return Math.round((value <= 0.0031308 ? value * 12.92 : 1.055 * value ** (1 / 2.4) - 0.055) * 255);
}

class VoxelShade {
  readonly #cell: number;
  readonly #from: readonly [number, number, number];
  readonly #across: number;
  readonly #layer: number;
  readonly #filled: Uint8Array;

  constructor(corners: readonly Corner[], readonly reach: number) {
    const cell = reach / OCCLUSION_STEPS;
    this.#cell = cell;
    const low = [Infinity, Infinity, Infinity];
    const high = [-Infinity, -Infinity, -Infinity];
    for (const { point } of corners) {
      for (const [axis, value] of [point.x, point.y, point.z].entries()) {
        low[axis] = Math.min(low[axis]!, value);
        high[axis] = Math.max(high[axis]!, value);
      }
    }
    const from = low.map((value) => Math.floor(value / cell) - OCCLUSION_STEPS - 1) as [number, number, number];
    const [w, d, h] = high.map((value, axis) => Math.floor(value / cell) + OCCLUSION_STEPS + 2 - from[axis]!) as [number, number, number];
    this.#from = from;
    this.#across = w;
    this.#layer = w * d;
    this.#filled = new Uint8Array(w * d * h);
    for (let i = 0; i < corners.length; i += 3) {
      const [p, q, r] = [corners[i]!.point, corners[i + 1]!.point, corners[i + 2]!.point];
      const steps = Math.max(1, Math.ceil(p.distanceTo(q) / cell / 0.7));
      const down = Math.max(1, Math.ceil(p.distanceTo(r) / cell / 0.7));
      const [ux, uy, uz, vx, vy, vz] = [q.x - p.x, q.y - p.y, q.z - p.z, r.x - p.x, r.y - p.y, r.z - p.z];
      for (let u = 0; u <= steps; u += 1) {
        const s = u / steps;
        const last = down * (1 - s);
        for (let v = 0; v <= last; v += 1) {
          const t = v / down;
          this.#filled[this.#at(p.x + ux * s + vx * t, p.y + uy * s + vy * t, p.z + uz * s + vz * t)] = 1;
        }
      }
    }
  }

  #at(x: number, y: number, z: number): number {
    const [x0, y0, z0] = this.#from;
    const cell = this.#cell;
    return (Math.floor(z / cell) - z0) * this.#layer + (Math.floor(y / cell) - y0) * this.#across + Math.floor(x / cell) - x0;
  }

  openness({ x, y, z }: THREE.Vector3, normal: THREE.Vector3): number {
    const isSteep = Math.abs(normal.z) > 0.9;
    let [rx, ry, rz] = isSteep ? [0, -normal.z, normal.y] : [-normal.y, normal.x, 0];
    const length = Math.hypot(rx, ry, rz) || 1;
    [rx, ry, rz] = [rx / length, ry / length, rz / length];
    const [fx, fy, fz] = [normal.y * rz - normal.z * ry, normal.z * rx - normal.x * rz, normal.x * ry - normal.y * rx];
    let hidden = 0;
    for (const [i, j, k] of OCCLUSION_RAYS) {
      const dx = rx * i + fx * j + normal.x * k;
      const dy = ry * i + fy * j + normal.y * k;
      const dz = rz * i + fz * j + normal.z * k;
      for (let step = 1.6; step <= OCCLUSION_STEPS; step += 1) {
        const t = step * this.#cell;
        const height = z + dz * t;
        if (height >= 0 && this.#filled[this.#at(x + dx * t, y + dy * t, height)] === 0) continue;
        hidden += (1 - t / this.reach) * (height < 0 ? GROUND_OCCLUSION : 1);
        break;
      }
    }
    return 1 - hidden / OCCLUSION_RAYS.length;
  }
}

export class Carver {
  readonly random: () => number;
  readonly #corners: Corner[] = [];
  readonly #reach: number;
  readonly #stack: THREE.Matrix4[];
  #caster: Carver | null = null;

  constructor(seed: number, reach = 0.7, stack = [new THREE.Matrix4()]) {
    this.random = seeded(seed);
    this.#reach = reach;
    this.#stack = stack;
  }

  get caster(): Carver {
    this.#caster ??= new Carver(1, 0, this.#stack);
    return this.#caster;
  }

  at(move: Vec, turn: Vec, draw: () => void): void {
    this.#stack.push(this.#stack.at(-1)!.clone().multiply(placed(move, turn)));
    draw();
    this.#stack.pop();
  }

  box(size: Vec, at: Vec, color: number, bevel = 0, finish: Finish & { readonly taper?: number } = {}): void {
    const half = size.map((s) => s / 2) as [number, number, number];
    const round = Math.min(bevel, Math.min(...size) * 0.49);
    const taper = finish.taper ?? 1;
    const points: Vec[] = [];
    for (let corner = 0; corner < 8; corner += 1) {
      for (let axis = 0; axis < 3; axis += 1) {
        const p = half.map((h, k) => ((corner >> k) & 1 ? 1 : -1) * (k === axis ? h : h - round));
        const narrow = p[2]! > 0 ? taper : 1;
        points.push([p[0]! * narrow, p[1]! * narrow, p[2]!]);
      }
    }
    const id = (corner: number, axis: number) => corner * 3 + axis;
    const faces: number[][] = [];
    const owners: number[] = [];
    for (let axis = 0; axis < 3; axis += 1) {
      const b = 1 << ((axis + 1) % 3);
      const c = 1 << ((axis + 2) % 3);
      for (const s of [0, 1 << axis]) {
        for (const corner of [s, s | b, s | b | c, s | c]) owners[id(corner, axis)] = faces.length;
        faces.push([s, s | b, s | b | c, s | c].map((corner) => id(corner, axis)));
      }
    }
    if (round > 0) {
      for (let axis = 0; axis < 3; axis += 1) {
        const [b, c] = [(axis + 1) % 3, (axis + 2) % 3];
        for (const s of [0, 1 << b, 1 << c, (1 << b) | (1 << c)]) {
          faces.push([id(s, b), id(s | (1 << axis), b), id(s | (1 << axis), c), id(s, c)]);
        }
      }
      for (let corner = 0; corner < 8; corner += 1) faces.push([id(corner, 0), id(corner, 1), id(corner, 2)]);
    }
    const outward = faces.map((face) => {
      const n = faceNormal(points, face);
      const [x, y, z] = points[face[0]!]!;
      if (n.x * x + n.y * y + n.z * z >= 0) return face;
      return face.toReversed();
    });
    const normals = owners.map((owner) => faceNormal(points, outward[owner]!));
    this.#emit(points, outward, placed(at, finish.turn), color, finish, normals);
  }

  quad(width: number, height: number, at: Vec, color: number, finish: Finish = {}): void {
    const [x, z] = [width / 2, height / 2];
    this.#emit([[-x, 0, -z], [x, 0, -z], [x, 0, z], [-x, 0, z]], [[0, 1, 2, 3]], placed(at, finish.turn), color, finish);
  }

  lathe(profile: readonly (readonly [number, number])[], at: Vec, color: number, sides: number, finish: Finish & { readonly stretch?: Vec } = {}): void {
    const outline = profile.filter(([r, z], i) => i === 0 || Math.hypot(r - profile[i - 1]![0], z - profile[i - 1]![1]) > 1e-5);
    const points: Vec[] = [];
    const rings = outline.map(([r, z]) => {
      const count = r < 1e-4 ? 1 : sides;
      return Array.from({ length: count }, (_, i) => points.push([Math.cos((i / sides) * TAU) * r, Math.sin((i / sides) * TAU) * r, z]) - 1);
    });
    const faces: number[][] = [];
    for (let k = 1; k < rings.length; k += 1) {
      const [low, high] = [rings[k - 1]!, rings[k]!];
      if (low.length === 1 && high.length === 1) continue;
      for (let i = 0; i < sides; i += 1) {
        const j = (i + 1) % sides;
        if (low.length === 1) faces.push([low[0]!, high[j]!, high[i]!]);
        else if (high.length === 1) faces.push([low[i]!, low[j]!, high[0]!]);
        else faces.push([low[i]!, low[j]!, high[j]!, high[i]!]);
      }
    }
    if (rings[0]!.length > 1) faces.push(rings[0]!.toReversed());
    if (rings.at(-1)!.length > 1) faces.push(rings.at(-1)!);
    this.#emitSolid(points, faces, placed(at, finish.turn, finish.stretch), color, finish);
  }

  cylinder(radius: number, height: number, at: Vec, color: number, bevel = 0, sides = 16, finish: Finish = {}): void {
    const b = Math.min(bevel, height * 0.45, radius * 0.9);
    this.lathe([[radius - b, 0], [radius - b * 0.3, b * 0.3], [radius, b], [radius, height - b], [radius - b * 0.3, height - b * 0.3], [radius - b, height]], at, color, sides, finish);
  }

  ball(radius: number, at: Vec, color: number, detail: 1 | 2 | 3 = 2, finish: Finish & { readonly stretch?: Vec; readonly rough?: number } = {}): void {
    const sides = [6, 9, 14][detail - 1]!;
    const rows = [3, 5, 8][detail - 1]!;
    const wave = this.random() * 20;
    const points: Vec[] = [];
    const normals: THREE.Vector3[] = [];
    const rings = Array.from({ length: rows + 1 }, (_, row) => {
      const angle = (row / rows - 0.5) * Math.PI;
      const count = row === 0 || row === rows ? 1 : sides;
      return Array.from({ length: count }, (__, i) => {
        const turn = ((i + (row % 2) / 2) / sides) * TAU;
        const n = new THREE.Vector3(Math.cos(turn) * Math.cos(angle), Math.sin(turn) * Math.cos(angle), Math.sin(angle));
        const r = radius * (1 + (finish.rough ?? 0) * Math.sin(n.x * 3 + wave) * Math.cos(n.y * 3 - wave + n.z * 2));
        normals.push(n);
        return points.push([n.x * r, n.y * r, n.z * r]) - 1;
      });
    });
    const faces: number[][] = [];
    for (let row = 1; row <= rows; row += 1) {
      const [low, high] = [rings[row - 1]!, rings[row]!];
      const lag = row % 2;
      for (let i = 0; i < sides; i += 1) {
        const j = (i + 1) % sides;
        if (low.length === 1) faces.push([low[0]!, high[j]!, high[i]!]);
        else if (high.length === 1) faces.push([low[i]!, low[j]!, high[0]!]);
        else if (lag) faces.push([low[i]!, low[j]!, high[i]!], [low[j]!, high[j]!, high[i]!]);
        else faces.push([low[i]!, low[j]!, high[j]!], [low[i]!, high[j]!, high[i]!]);
      }
    }
    this.#emit(points, faces, placed(at, finish.turn, finish.stretch), color, finish, normals);
  }

  tube(path: readonly Vec[], radius: number, color: number, sides = 8, finish: Finish & { readonly isClosed?: boolean } = {}): void {
    const spine = path.map((p) => new THREE.Vector3(...p));
    const count = spine.length;
    const points: Vec[] = [];
    const axis = new THREE.Vector3();
    let right: THREE.Vector3 | null = null;
    const rings = spine.map((p, i) => {
      const next = finish.isClosed ? spine[(i + 1) % count]! : spine[Math.min(count - 1, i + 1)]!;
      const last = finish.isClosed ? spine[(i + count - 1) % count]! : spine[Math.max(0, i - 1)]!;
      axis.subVectors(next, last).normalize();
      right = right ? right.clone().addScaledVector(axis, -right.dot(axis)) : new THREE.Vector3().crossVectors(axis, Math.abs(axis.z) > 0.99 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 0, 1));
      right.normalize();
      const front = new THREE.Vector3().crossVectors(axis, right);
      return Array.from({ length: sides }, (_, k) => {
        const spot = p.clone().addScaledVector(right!, Math.cos((k / sides) * TAU) * radius).addScaledVector(front, Math.sin((k / sides) * TAU) * radius);
        return points.push([spot.x, spot.y, spot.z]) - 1;
      });
    });
    const faces: number[][] = [];
    for (let i = finish.isClosed ? 0 : 1; i < count; i += 1) {
      const [low, high] = [rings[(i + count - 1) % count]!, rings[i]!];
      for (let k = 0; k < sides; k += 1) faces.push([low[k]!, low[(k + 1) % sides]!, high[(k + 1) % sides]!, high[k]!]);
    }
    if (!finish.isClosed) faces.push(rings[0]!.toReversed(), rings.at(-1)!);
    this.#emitSolid(points, faces, new THREE.Matrix4(), color, { smooth: sides < 6 ? 95 : 70, ...finish });
  }

  ring(radius: number, thickness: number, at: Vec, color: number, segments: number, sides: number, turn: Vec = [0, 0, 0], arc = TAU): void {
    const isClosed = arc >= TAU;
    const path = Array.from({ length: isClosed ? segments : segments + 1 }, (_, i): Vec => [Math.cos((i / segments) * arc) * radius, Math.sin((i / segments) * arc) * radius, 0]);
    this.at(at, turn, () => this.tube(path, thickness, color, sides, { isClosed }));
  }

  sheet(rows: readonly (readonly Vec[])[], inside: Vec, skinOf: (row: number, column: number) => Skin | null, smooth = 42): void {
    const across = rows[0]!.length;
    const points = rows.flat();
    const faces: number[][] = [];
    const skins: Skin[] = [];
    let outward = 0;
    for (let row = 1; row < rows.length; row += 1) {
      for (let column = 1; column < across; column += 1) {
        const skin = skinOf(row - 1, column - 1);
        if (!skin) continue;
        const [low, high] = [(row - 1) * across + column, row * across + column];
        const face = [low - 1, low, high, high - 1];
        const normal = faceNormal(points, face, false);
        const [x, y, z] = points[low]!;
        outward += normal.x * (x - inside[0]) + normal.y * (y - inside[1]) + normal.z * (z - inside[2]);
        faces.push(face);
        skins.push(skin);
      }
    }
    const turned = outward < 0 ? faces.map((face) => face.toReversed()) : faces;
    this.#emit(points, turned, new THREE.Matrix4(), 0, { smooth }, undefined, skins);
  }

  skin(left: readonly Vec[], right: readonly Vec[], center: Vec, color: number): void {
    const points = left.flatMap((p, i) => [p, right[i]!]);
    const normals = points.map(([x, y, z]) => new THREE.Vector3(x - center[0], y - center[1], (z - center[2]) * 0.7).normalize());
    const faces = left.slice(1).map((_, i) => [i * 2, i * 2 + 1, i * 2 + 3, i * 2 + 2]);
    this.#emit(points, faces, new THREE.Matrix4(), color, {}, normals);
  }

  leaf(length: number, width: number, at: Vec, turn: Vec, tip: number, base: number, sway: number): void {
    const rows = 4;
    const points: Vec[] = [];
    for (let i = 0; i <= rows; i += 1) {
      const t = i / rows;
      const w = width * Math.sin(Math.PI * Math.min(1, t * 0.92 + 0.06)) ** 0.8 * 0.5;
      const drop = -0.3 * length * t * t;
      points.push([-w, length * t, drop + 0.25 * w], [0, length * t, drop], [w, length * t, drop + 0.25 * w]);
    }
    for (let i = 0; i < rows; i += 1) {
      const strip = points.slice(i * 3, i * 3 + 6);
      this.#emit(strip, [[0, 1, 4, 3], [1, 2, 5, 4]], placed(at, turn), blend(base, tip, (i + 1) / rows), { foot: blend(base, tip, i / rows), sway, smooth: 60 });
    }
  }

  write(text: string, size: number, at: Vec, color: number, turn: Vec, thickness: number, finish: Finish = {}): void {
    const advance = (letter: string) => (letter === " " ? 0.4 : letter === "I" ? 0.42 : 0.84);
    const total = [...text].reduce((sum, letter) => sum + advance(letter), 0) - 0.22;
    this.at(at, turn, () => {
      let from = -total / 2;
      for (const letter of text) {
        for (const stroke of STROKES[letter] ?? []) {
          this.tube(stroke.map(([x, z]): Vec => [(from + x) * size, 0, (z - 0.5) * size]), thickness, color, 4, finish);
        }
        from += advance(letter);
      }
    });
  }

  #emitSolid(points: readonly Vec[], faces: readonly (readonly number[])[], matrix: THREE.Matrix4, color: number, finish: Finish): void {
    let volume = 0;
    for (const face of faces) {
      const [ax, ay, az] = points[face[0]!]!;
      for (let k = 2; k < face.length; k += 1) {
        const [bx, by, bz] = points[face[k - 1]!]!;
        const [cx, cy, cz] = points[face[k]!]!;
        volume += ax * (by * cz - bz * cy) + ay * (bz * cx - bx * cz) + az * (bx * cy - by * cx);
      }
    }
    this.#emit(points, volume < 0 ? faces.map((face) => face.toReversed()) : faces, matrix, color, finish);
  }

  #emit(points: readonly Vec[], faces: readonly (readonly number[])[], matrix: THREE.Matrix4, color: number, finish: Finish, normals?: readonly THREE.Vector3[], skins?: readonly Skin[]): void {
    const world = this.#stack.at(-1)!.clone().multiply(matrix);
    const turn = new THREE.Matrix3().getNormalMatrix(world);
    const spots = points.map((p) => new THREE.Vector3(...p));
    const heights = spots.map((spot) => spot.clone().applyMatrix4(matrix).z);
    const low = Math.min(...heights);
    const span = Math.max(1e-5, Math.max(...heights) - low);
    const code = finish.glow
      ? GLOW_CODE
      : finish.paint
        ? PAINT_CODE
        : finish.glass
          ? GLASS_CODE + Math.floor(this.random() * GLASS_SHADES)
          : (finish.code ?? MATTE_CODE + Math.round(Math.min(1, finish.sway ?? 0) * 15));
    const flat = faces.map((face) => faceNormal(points, face, false));
    const around = new Map<number, number[]>();
    if (!normals) {
      faces.forEach((face, i) => {
        for (const vertex of face) {
          const near = around.get(vertex);
          if (near) near.push(i);
          else around.set(vertex, [i]);
        }
      });
    }
    const limit = Math.cos(((finish.smooth ?? 42) * Math.PI) / 180);
    const units = flat.map((n) => n.clone().normalize());
    faces.forEach((face, i) => {
      const corners = face.map((vertex): Corner => {
        const normal = new THREE.Vector3();
        if (normals) normal.copy(normals[vertex]!);
        else for (const other of around.get(vertex)!) if (units[other]!.dot(units[i]!) >= limit) normal.add(flat[other]!);
        return {
          point: spots[vertex]!.clone().applyMatrix4(world),
          normal: normal.applyMatrix3(turn).normalize(),
          color: skins ? skins[i]!.color : finish.foot === undefined ? color : blend(finish.foot, color, (heights[vertex]! - low) / span),
          code: skins?.[i]!.code ?? code,
        };
      });
      for (let k = 2; k < corners.length; k += 1) this.#corners.push(corners[0]!, corners[k - 1]!, corners[k]!);
    });
  }

  build(): PackedGeometry {
    const corners = this.#corners;
    const shade = this.#reach > 0 ? new VoxelShade(corners, this.#reach) : null;
    const known = new Map<number, number>();
    const next: number[] = [];
    const finish: number[] = [];
    const position: number[] = [];
    const normal: number[] = [];
    const tone: number[] = [];
    const pack = (value: number, unit: number) => Math.round(value * unit);
    const index = corners.map(({ point: p, normal: n, color, code }) => {
      const [x, y, z] = [pack(p.x / KIT_UNIT, 32767), pack(p.z / KIT_UNIT, 32767), pack(-p.y / KIT_UNIT, 32767)];
      const [nx, ny, nz] = [pack(n.x, 127), pack(n.z, 127), pack(-n.y, 127)];
      const spot = ((x + 32768) * 65536 + y + 32768) * 65536 + z + 32768;
      const facing = ((nx + 128) * 256 + ny + 128) * 256 + nz + 128;
      const paint = color * 256 + code;
      const first = known.get(spot) ?? -1;
      for (let id = first; id >= 0; id = next[id]!) if (finish[id * 2] === facing && finish[id * 2 + 1] === paint) return id;
      const light = shade && code !== GLOW_CODE ? 0.42 + 0.58 * Math.min(1, shade.openness(p, n) * 1.25) : 1;
      const id = next.length;
      known.set(spot, id);
      next.push(first);
      finish.push(facing, paint);
      position.push(x, y, z, 0);
      normal.push(nx, ny, nz, 0);
      for (const shift of [16, 8, 0]) tone.push(toDisplay(LINEAR[(color >> shift) & 255]! * (shift === 0 ? light * 0.9 + 0.1 : light)));
      tone.push(code);
      return id;
    });
    return packGeometry(Int16Array.from(position), Int8Array.from(normal), Uint8Array.from(tone), index);
  }

  buildCaster(): PackedGeometry | null {
    return this.#caster && this.#caster.build();
  }
}

function placed(move: Vec, turn: Vec = [0, 0, 0], stretch: Vec = [1, 1, 1]): THREE.Matrix4 {
  return new THREE.Matrix4().compose(
    new THREE.Vector3(...move),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(turn[0], turn[1], turn[2], "ZYX")),
    new THREE.Vector3(...stretch),
  );
}

function faceNormal(points: readonly Vec[], face: readonly number[], isUnit = true): THREE.Vector3 {
  const normal = new THREE.Vector3();
  for (let i = 0; i < face.length; i += 1) {
    const [ax, ay, az] = points[face[i]!]!;
    const [bx, by, bz] = points[face[(i + 1) % face.length]!]!;
    normal.x += (ay - by) * (az + bz);
    normal.y += (az - bz) * (ax + bx);
    normal.z += (ax - bx) * (ay + by);
  }
  return isUnit ? normal.normalize() : normal;
}
