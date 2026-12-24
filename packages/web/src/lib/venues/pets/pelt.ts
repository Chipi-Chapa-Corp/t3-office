import { type Lump, surfaceOf } from "../../cat/melt.ts";
import type { Carver } from "../../world/carver.ts";
import type { Skin } from "../../world/mesh.ts";
import { along, cross, LACQUER_CODE, PAINT_CODE, type Vec, unit } from "../../world/sculptor.ts";
import { LIT, SIDES, TAU } from "../../world/shopJoinery.ts";
import { between, type Cell, Coat, type Tone } from "./coat.ts";

export interface Shape {
  readonly from: Vec;
  readonly to: Vec;
  readonly girth: number;
  readonly rows: number;
  readonly columns: number;
  readonly isSoft?: boolean;
  readonly liftAt?: (point: Vec) => number;
}

const TIP = 0.05;
const INK = 0x17151a;
const PAINT = { color: 0xffffff, code: PAINT_CODE } as const;
export const TINTED = -1;

export const lobe = (at: Vec, flat: Vec, merge = 0.02, to = at, radii: readonly [number, number] = [1, 1]): Lump<"pelt"> => ({ from: at, to, radii, flat, merge, bones: ["pelt", "pelt"], grain: () => [0, 0] });
export const limb = (from: Vec, to: Vec, thick: number, thin: number, merge = 0.02): Lump<"pelt"> => lobe(from, [1, 1, 1], merge, to, [thick, thin]);

const skinOf = (tone: number): Skin => (tone === TINTED ? PAINT : { color: tone });

export function pelt(a: Carver, lumps: readonly Lump<"pelt">[], { from, to, girth, rows, columns, isSoft = false, liftAt = () => 0 }: Shape, toneAt: Tone): void {
  const settle = surfaceOf(lumps);
  const middle = between(from, to);
  const reach: Vec = [(to[0] - from[0]) / 2, (to[1] - from[1]) / 2, (to[2] - from[2]) / 2];
  const right = unit(cross(unit(reach), Math.abs(unit(reach)[2]) > 0.9 ? [0, 1, 0] : [0, 0, 1]));
  const up = unit(cross(right, unit(reach)));
  const spots = Array.from({ length: rows + 1 }, (_, row) => {
    const lean = TIP + (row / rows) * (Math.PI - TIP * 2);
    return Array.from({ length: columns }, (__, column) => {
      const turn = (column / columns) * TAU;
      return settle(along(along(along(middle, reach, -Math.cos(lean)), right, Math.sin(turn) * Math.sin(lean) * girth), up, -Math.cos(turn) * Math.sin(lean) * girth));
    });
  }).flat();
  const cells = Array.from({ length: rows * columns }, (_, i): Cell => {
    const next = i % columns === columns - 1 ? i + 1 - columns : i + 1;
    return [i, next, next + columns, i + columns];
  });
  const first = Array.from({ length: columns }, (_, column) => column);
  const ends = [first.toReversed(), first.map((column) => rows * columns + column)];
  const lifted = (all: readonly { readonly point: Vec; readonly out: Vec }[]) => all.map(({ point, out }) => along(point, out, liftAt(point)));
  if (isSoft) {
    a.patchwork(lifted(spots), [...cells, ...ends].map((corners) => ({ corners, skin: skinOf(INK) })), middle, 80, spots.map(({ point, out }) => toneAt(point, out)));
    return;
  }
  const coat = new Coat(spots, cells, ends, settle, toneAt);
  a.patchwork(lifted(coat.spots), coat.patches.map(({ corners, tone }) => ({ corners, skin: skinOf(tone) })), middle, 80);
}

export function web(a: Carver, rows: readonly (readonly Vec[])[], thick: number, toneAt: (row: number, column: number) => number): void {
  const across = rows[0]!.length;
  const out = rows.map((row, i) => row.map((_, k) => {
    const [ahead, back, right, left] = [rows[Math.min(i + 1, rows.length - 1)]![k]!, rows[Math.max(i - 1, 0)]![k]!, row[Math.min(k + 1, across - 1)]!, row[Math.max(k - 1, 0)]!];
    return unit(cross(along(ahead, back, -1), along(right, left, -1)));
  }));
  const [row, column] = [rows.length >> 1, across >> 1];
  for (const side of SIDES) a.sheet(rows.map((line, i) => line.map((point, k) => along(point, out[i]![k]!, side * thick))), along(rows[row]![column]!, out[row]![column]!, side * -0.2), (i, k) => skinOf(toneAt(i, k)), 80);
}

export interface Lock {
  readonly near: Vec;
  readonly flow: Vec;
  readonly long: number;
  readonly wide: number;
  readonly loose?: number;
  readonly tone: number;
}

const STRAND = [{ share: 0.55, lift: -0.35 }, { share: 1, lift: 0.12 }, { share: 0.85, lift: 0.14 }, { share: 0.08, lift: 0 }] as const;
const EDGES = [[-1, 0], [0, 1], [1, 0], [0, -1], [-1, 0]] as const;

export function locks(a: Carver, lumps: readonly Lump<"pelt">[], strands: readonly Lock[]): void {
  const settle = surfaceOf(lumps);
  for (const { near, flow, long, wide, loose = 0, tone } of strands) {
    let { point, out } = settle(near);
    const root = point;
    const rings = STRAND.map(({ share, lift }, step) => {
      const way = unit(along(flow, out, -(flow[0] * out[0] + flow[1] * out[1] + flow[2] * out[2])));
      const side = cross(way, out);
      const heart = along(point, out, wide * lift + loose * step ** 2);
      const ring = EDGES.map(([across, up]) => along(along(heart, side, across * share * wide), out, up * share * wide * 0.5));
      ({ point, out } = settle(along(point, way, long / (STRAND.length - 1))));
      return ring;
    });
    a.sheet(rings, root, () => skinOf(tone), 180);
  }
}

export function eyes(a: Carver, size: number, [x, y, z]: Vec, { iris = 0x3a2418, rim = 0x2b211c, lean = -0.35 }: { readonly iris?: number; readonly rim?: number; readonly lean?: number } = {}): void {
  for (const side of SIDES) {
    a.at([side * x, y, z], [0, 0, side * lean], () => {
      a.ball(size * 1.2, [side * -size * 0.16, 0, 0], rim, 2, { stretch: [0.55, 1.02, 0.98] });
      a.ball(size, [0, 0, 0], iris, 3, { stretch: [0.62, 1, 1], code: LACQUER_CODE });
      a.ball(size * 0.8, [side * size * 0.23, -size * 0.04, 0], INK, 2, { stretch: [0.62, 1, 1], code: LACQUER_CODE });
      a.ball(size * 0.27, [side * size * 0.52, -size * 0.36, size * 0.42], 0xffffff, 1, LIT);
    });
  }
}

export function speckle([x, y, z]: Vec, size: number, seed: number): number {
  const [u, v, w] = [x / size + seed * 3.1, y / size + seed * 1.7, z / size + seed];
  return (Math.sin(u * 1.9 + Math.sin(v * 1.3 + w) * 1.4) + Math.sin(v * 2.1 + Math.sin(w * 1.7 + u) * 1.2) + Math.sin(w * 1.6 + u * 0.7)) / 3;
}
