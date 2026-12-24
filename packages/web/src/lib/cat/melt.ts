import { type Mesh, smooth } from "../people/form.ts";
import { type Vec, along, mix, unit } from "../world/sculptor.ts";

export interface Lump<Bone extends string> {
  readonly from: Vec;
  readonly to: Vec;
  readonly radii: readonly [number, number];
  readonly flat: Vec;
  readonly merge: number;
  readonly bones: readonly [Bone, Bone];
  readonly grain: (point: Vec, axis: Vec) => readonly [across: number, along: number];
}

export interface Skin {
  readonly point: Vec;
  readonly out: Vec;
}

export type Settle = (near: Vec, lift?: number) => Skin;

const BLOCK = 4;
const REACH = 0.006;
const SPREADS = 16;
const OPEN = 0.014;
const CORNERS = [[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0], [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1]] as const;
const EDGES = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]] as const;

export function rule(from: number, to: number, stepAt: (at: number) => number): number[] {
  const marks = [from];
  while (marks.at(-1)! < to) marks.push(marks.at(-1)! + stepAt(marks.at(-1)!));
  return marks;
}

const FIELDS = 14;

class Field {
  readonly #numbers: Float64Array;
  readonly all: Uint8Array;
  share = 0;

  constructor(lumps: readonly Lump<string>[]) {
    this.all = Uint8Array.from(lumps.keys());
    this.#numbers = Float64Array.from(
      lumps.flatMap(({ from, to, radii, flat, merge }) => {
        const way = [to[0] - from[0], to[1] - from[1], to[2] - from[2]] as const;
        const length = way[0] ** 2 + way[1] ** 2 + way[2] ** 2;
        return [...from, ...way, length === 0 ? 0 : 1 / length, radii[0], radii[1] - radii[0], 1 / flat[0], 1 / flat[1], 1 / flat[2], merge, 0];
      }),
    );
  }

  distance(lump: number, x: number, y: number, z: number): number {
    const m = this.#numbers;
    const at = lump * FIELDS;
    const px = x - m[at]!;
    const py = y - m[at + 1]!;
    const pz = z - m[at + 2]!;
    const wx = m[at + 3]!;
    const wy = m[at + 4]!;
    const wz = m[at + 5]!;
    const t = Math.max(0, Math.min(1, (px * wx + py * wy + pz * wz) * m[at + 6]!));
    this.share = t;
    const thin = 1 / (m[at + 7]! + m[at + 8]! * t);
    const fx = m[at + 9]! * thin;
    const fy = m[at + 10]! * thin;
    const fz = m[at + 11]! * thin;
    const qx = (px - wx * t) * fx;
    const qy = (py - wy * t) * fy;
    const qz = (pz - wz * t) * fz;
    const near = Math.sqrt(qx * qx + qy * qy + qz * qz);
    const steep = Math.sqrt(qx * qx * fx * fx + qy * qy * fy * fy + qz * qz * fz * fz);
    return steep === 0 ? -1 / thin : (near * (near - 1)) / steep;
  }

  depth(lumps: Uint8Array, x: number, y: number, z: number): number {
    const m = this.#numbers;
    let nearest = 1;
    for (let i = 0; i < lumps.length; i += 1) {
      const lump = lumps[i]!;
      const merge = m[lump * FIELDS + 12]!;
      const d = this.distance(lump, x, y, z);
      const touch = merge - Math.abs(nearest - d);
      nearest = Math.min(nearest, d) - (touch > 0 ? (touch * touch) / (4 * merge) : 0);
    }
    return nearest;
  }

  around(x: number, y: number, z: number, reach: number): Uint8Array {
    const m = this.#numbers;
    return this.all.filter((lump) => this.distance(lump, x, y, z) < reach + m[lump * FIELDS + 12]!);
  }

  slope(lumps: Uint8Array, x: number, y: number, z: number): Vec {
    const h = 0.0008;
    const a = this.depth(lumps, x + h, y - h, z - h);
    const b = this.depth(lumps, x - h, y - h, z + h);
    const c = this.depth(lumps, x - h, y + h, z - h);
    const d = this.depth(lumps, x + h, y + h, z + h);
    return unit([a - b - c + d, -a - b + c + d, -a + b - c + d]);
  }
}

export function surfaceOf(lumps: readonly Lump<string>[]): Settle {
  const field = new Field(lumps);
  return (near, lift = 0) => {
    let point = near;
    for (let round = 0; round < 6; round += 1) point = along(point, field.slope(field.all, ...point), -field.depth(field.all, ...point));
    const out = field.slope(field.all, ...point);
    return { point: along(point, out, lift), out };
  };
}

export function melt<Bone extends string>(lumps: readonly Lump<Bone>[], [xs, ys, zs]: readonly [readonly number[], readonly number[], readonly number[]]): Mesh<Bone> & { readonly crevice: readonly number[] } {
  const field = new Field(lumps);
  const [width, height] = [xs.length, ys.length];
  const at = (i: number, j: number, k: number) => i + width * (j + height * k);
  const known = new Float32Array(width * height * zs.length).fill(NaN);
  const corners = new Float64Array(8);
  const cells = new Map<number, number>();
  const points: Vec[] = [];
  const normals: Vec[] = [];
  const crevice: number[] = [];
  const spots: (readonly [number, number, number])[] = [];
  const last = (marks: readonly number[], from: number) => Math.min(from + BLOCK, marks.length - 1);
  for (let k0 = 0; k0 < zs.length - 1; k0 += BLOCK) {
    for (let j0 = 0; j0 < height - 1; j0 += BLOCK) {
      for (let i0 = 0; i0 < width - 1; i0 += BLOCK) {
        const [i1, j1, k1] = [last(xs, i0), last(ys, j0), last(zs, k0)];
        const half = Math.hypot(xs[i1]! - xs[i0]!, ys[j1]! - ys[j0]!, zs[k1]! - zs[k0]!) / 2;
        const middle = [(xs[i0]! + xs[i1]!) / 2, (ys[j0]! + ys[j1]!) / 2, (zs[k0]! + zs[k1]!) / 2] as const;
        const near = field.around(...middle, half * 2);
        if (near.length === 0 || Math.abs(field.depth(near, ...middle)) > half * 1.6) continue;
        for (let k = k0; k <= k1; k += 1) {
          for (let j = j0; j <= j1; j += 1) {
            for (let i = i0; i <= i1; i += 1) {
              const spot = at(i, j, k);
              if (Number.isNaN(known[spot]!)) known[spot] = field.depth(near, xs[i]!, ys[j]!, zs[k]!);
            }
          }
        }
        for (let k = k0; k < k1; k += 1) {
          for (let j = j0; j < j1; j += 1) {
            for (let i = i0; i < i1; i += 1) {
              let inside = 0;
              for (let c = 0; c < 8; c += 1) {
                corners[c] = known[at(i + CORNERS[c]![0], j + CORNERS[c]![1], k + CORNERS[c]![2])]!;
                if (corners[c]! < 0) inside += 1;
              }
              if (inside === 0 || inside === 8) continue;
              let [x, y, z, crossings] = [0, 0, 0, 0];
              for (const [a, b] of EDGES) {
                const [da, db] = [corners[a]!, corners[b]!];
                if (da < 0 === db < 0) continue;
                const t = da / (da - db);
                const [ca, cb] = [CORNERS[a]!, CORNERS[b]!];
                x += mix(xs[i + ca[0]]!, xs[i + cb[0]]!, t);
                y += mix(ys[j + ca[1]]!, ys[j + cb[1]]!, t);
                z += mix(zs[k + ca[2]]!, zs[k + cb[2]]!, t);
                crossings += 1;
              }
              const spot: Vec = [x / crossings, y / crossings, z / crossings];
              const settled = along(spot, field.slope(near, ...spot), -field.depth(near, ...spot));
              cells.set(at(i, j, k), points.length);
              points.push(settled);
              const out = field.slope(near, ...settled);
              normals.push(out);
              crevice.push(Math.max(0, 1 - field.depth(field.all, ...along(settled, out, OPEN)) / OPEN));
              spots.push([i, j, k]);
            }
          }
        }
      }
    }
  }

  const triangles: number[] = [];
  for (const [i, j, k] of spots) {
    const here = known[at(i, j, k)]!;
    for (const [axis, step] of ([[0, [1, 0, 0]], [1, [0, 1, 0]], [2, [0, 0, 1]]] as const)) {
      const there = known[at(i + step[0], j + step[1], k + step[2])]!;
      if (here < 0 === there < 0) continue;
      const [a, b, c, d] = ([[0, 0], [1, 0], [1, 1], [0, 1]] as const).map(([u, v]) =>
        cells.get(axis === 0 ? at(i, j - u, k - v) : axis === 1 ? at(i - v, j, k - u) : at(i - u, j - v, k))!,
      ) as [number, number, number, number];
      triangles.push(...(here < 0 ? [a, b, c, a, c, d] : [a, c, b, a, d, c]));
    }
  }

  return { points, normals, crevice, ...bindTo(lumps, field, points, triangles), triangles };
}

function bindTo<Bone extends string>(lumps: readonly Lump<Bone>[], field: Field, points: readonly Vec[], triangles: readonly number[]) {
  const bones = [...new Set(lumps.flatMap(({ bones }) => bones))];
  const codes = lumps.map(({ bones: [a, b] }) => [bones.indexOf(a), bones.indexOf(b)] as const);
  const count = bones.length;
  let weights = new Float32Array(points.length * count);
  const cloth = points.map(([x, y, z], v) => {
    const hits = lumps.map((_, i) => ({ distance: field.distance(i, x, y, z), along: field.share, share: smooth(0, 1, field.share) }));
    const nearest = Math.min(...hits.map(({ distance }) => distance));
    hits.forEach(({ distance, share }, i) => {
      const weight = Math.exp((nearest - distance) / REACH);
      weights[v * count + codes[i]![0]]! += weight * (1 - share);
      weights[v * count + codes[i]![1]]! += weight * share;
    });
    const { from, to, grain } = lumps[hits.findIndex(({ distance }) => distance === nearest)]!;
    const { along: t } = hits.find(({ distance }) => distance === nearest)!;
    return grain([x, y, z], [mix(from[0], to[0], t), mix(from[1], to[1], t), mix(from[2], to[2], t)]);
  });
  for (let round = 0; round < SPREADS; round += 1) {
    const next = weights.slice();
    for (let corner = 0; corner < triangles.length; corner += 1) {
      const [a, b] = [triangles[corner]!, triangles[corner % 3 === 2 ? corner - 2 : corner + 1]!];
      for (let bone = 0; bone < count; bone += 1) {
        next[a * count + bone]! += weights[b * count + bone]! * 0.5;
        next[b * count + bone]! += weights[a * count + bone]! * 0.5;
      }
    }
    for (let v = 0; v < points.length; v += 1) {
      let total = 0;
      for (let bone = 0; bone < count; bone += 1) total += next[v * count + bone]!;
      for (let bone = 0; bone < count; bone += 1) next[v * count + bone]! /= total;
    }
    weights = next;
  }
  const binds = points.map((_, v): readonly [Bone, Bone, number] => {
    let [first, second] = [0, 1];
    const weightOf = (bone: number) => weights[v * count + bone]!;
    if (weightOf(second) > weightOf(first)) [first, second] = [second, first];
    for (let bone = 2; bone < count; bone += 1) {
      if (weightOf(bone) > weightOf(first)) [first, second] = [bone, first];
      else if (weightOf(bone) > weightOf(second)) second = bone;
    }
    return [bones[first]!, bones[second]!, weightOf(second) / (weightOf(first) + weightOf(second))];
  });
  return { binds, cloth };
}
