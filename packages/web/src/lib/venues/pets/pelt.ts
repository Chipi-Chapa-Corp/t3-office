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
  readonly coat?: "cut" | "soft" | "tinted";
  readonly isBareAt?: (point: Vec) => boolean;
  readonly liftAt?: (point: Vec) => number;
}

const TIP = 0.05;
const THIN = 0.0005;
const INK = 0x17151a;
export const PAINT: Skin = { color: 0xffffff, code: PAINT_CODE };
export const BARE: Skin = { color: INK };
export const TINTED = -1;

export const lobe = (at: Vec, flat: Vec, merge = 0.02, to = at, radii: readonly [number, number] = [1, 1]): Lump<"pelt"> => ({ from: at, to, radii, flat, merge, bones: ["pelt", "pelt"], grain: () => [0, 0] });
export const limb = (from: Vec, to: Vec, thick: number, thin: number, merge = 0.02): Lump<"pelt"> => lobe(from, [1, 1, 1], merge, to, [thick, thin]);

const skinOf = (tone: number): Skin => (tone === TINTED ? PAINT : { color: tone });

export function pelt(a: Carver, lumps: readonly Lump<"pelt">[], { from, to, girth, rows, columns, coat = "cut", isBareAt = () => coat === "soft", liftAt = () => 0 }: Shape, toneAt: Tone): void {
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
  if (coat !== "cut") {
    const patches = [...cells, ...ends].map((corners) => ({ corners, skin: isBareAt(spots[corners[0]!]!.point) ? BARE : PAINT }));
    a.patchwork(lifted(spots), patches, middle, 80, spots.map(({ point, out }) => toneAt(point, out)));
    return;
  }
  const { spots: all, patches } = new Coat(spots, cells, ends, settle, toneAt);
  a.patchwork(lifted(all), patches.map(({ corners, tone }) => ({ corners, skin: skinOf(tone) })), middle, 80);
}

export function web(a: Carver, rows: readonly (readonly Vec[])[], dyeAt: (row: number, column: number) => number, isBareAt: (column: number) => boolean = () => false): void {
  const across = rows[0]!.length;
  const front = Array.from({ length: (rows.length - 1) * (across - 1) }, (_, i) => {
    const [row, column] = [Math.floor(i / (across - 1)), i % (across - 1)];
    const low = row * across + column;
    return { corners: [low, low + 1, low + across + 1, low + across], skin: isBareAt(column) ? BARE : PAINT };
  });
  const count = rows.length * across;
  const back = front.map(({ corners, skin }) => ({ corners: corners.map((corner) => corner + count).toReversed(), skin }));
  const under = rows.flatMap((points, row) => points.map((point, column) => {
    const ahead = along(points[Math.min(column + 1, across - 1)]!, points[Math.max(column - 1, 0)]!, -1);
    const aside = along(rows[Math.min(row + 1, rows.length - 1)]![column]!, rows[Math.max(row - 1, 0)]![column]!, -1);
    return along(point, unit(cross(ahead, aside)), -THIN);
  }));
  const dyes = rows.flatMap((points, row) => points.map((_, column) => dyeAt(row, column)));
  a.patchwork([...rows.flat(), ...under], [...front, ...back], null, 80, [...dyes, ...dyes]);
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

interface Look {
  readonly iris?: number;
  readonly rim?: number;
  readonly pupil?: number;
  readonly lean?: number;
}

const FACETS = 12;

export function eyes(a: Carver, size: number, [x, y, z]: Vec, { iris = 0x3a2418, rim = 0x2b211c, pupil = 0.78, lean = -0.35 }: Look = {}): void {
  const opening = Math.asin(pupil);
  const rings = [[0, 1], [opening * 0.55, 1], [opening, 1], [(opening + 1.4) / 2, 1], [1.4, 1], [1.72, 1.2]] as const;
  const skins: readonly Skin[] = [INK, INK, iris, iris].map((color) => ({ color, code: LACQUER_CODE }));
  for (const side of SIDES) {
    a.at([side * x, y, z], [0, 0, side * lean], () => {
      a.sheet(rings.map(([open, wide]) => Array.from({ length: FACETS + 1 }, (_, i): Vec => {
        const [turn, reach] = [((i % FACETS) / FACETS) * TAU, Math.sin(open) * wide * size];
        return [side * Math.cos(open) * size * 0.62, Math.cos(turn) * reach, Math.sin(turn) * reach];
      })), [0, 0, 0], (ring) => skins[ring] ?? { color: rim }, 80);
      a.ball(size * 0.27, [side * size * 0.52, -size * 0.36, size * 0.42], 0xffffff, 1, LIT);
    });
  }
}

export function speckle([x, y, z]: Vec, size: number, seed: number): number {
  const [u, v, w] = [x / size + seed * 3.1, y / size + seed * 1.7, z / size + seed];
  return (Math.sin(u * 1.9 + Math.sin(v * 1.3 + w) * 1.4) + Math.sin(v * 2.1 + Math.sin(w * 1.7 + u) * 1.2) + Math.sin(w * 1.6 + u * 0.7)) / 3;
}
