import { type Lump, surfaceOf } from "../../cat/melt.ts";
import type { Carver } from "../../world/carver.ts";
import { along, blend, cross, LACQUER_CODE, type Vec, unit } from "../../world/sculptor.ts";
import { LIT, SIDES, TAU } from "../../world/shopJoinery.ts";

export type Tone = (point: Vec, out: Vec) => number;

export interface Shape {
  readonly from: Vec;
  readonly to: Vec;
  readonly girth: number;
  readonly rows: number;
  readonly columns: number;
  readonly liftAt?: (point: Vec) => number;
}

const TIP = 0.05;
const INK = 0x17151a;
const HAIRS = 5;

export const lobe = (at: Vec, flat: Vec, merge = 0.02, to = at, radii: readonly [number, number] = [1, 1]): Lump<"pelt"> => ({ from: at, to, radii, flat, merge, bones: ["pelt", "pelt"], grain: () => [0, 0] });
export const limb = (from: Vec, to: Vec, thick: number, thin: number, merge = 0.02): Lump<"pelt"> => lobe(from, [1, 1, 1], merge, to, [thick, thin]);

export function pelt(a: Carver, lumps: readonly Lump<"pelt">[], { from, to, girth, rows, columns, liftAt = () => 0 }: Shape, toneAt: Tone): void {
  const settle = surfaceOf(lumps);
  const middle = along(along([0, 0, 0], from, 0.5), to, 0.5);
  const reach: Vec = [(to[0] - from[0]) / 2, (to[1] - from[1]) / 2, (to[2] - from[2]) / 2];
  const right = unit(cross(unit(reach), Math.abs(unit(reach)[2]) > 0.9 ? [0, 1, 0] : [0, 0, 1]));
  const up = unit(cross(right, unit(reach)));
  const skins = Array.from({ length: rows + 1 }, (_, row) => {
    const lean = TIP + (row / rows) * (Math.PI - TIP * 2);
    const ring = Array.from({ length: columns }, (_, column) => {
      const turn = (column / columns) * TAU;
      const near = along(along(along(middle, reach, -Math.cos(lean)), right, Math.sin(turn) * Math.sin(lean) * girth), up, -Math.cos(turn) * Math.sin(lean) * girth);
      const { point, out } = settle(near);
      return { point: along(point, out, liftAt(point)), out };
    });
    return [...ring, ring[0]!];
  });
  const hair = Array.from({ length: columns }, () => Math.floor(a.random() * HAIRS) / HAIRS - 0.4);
  a.sheet(skins.map((ring) => ring.map(({ point }) => point)), middle, (row, column) => {
    const { point, out } = skins[row]![column]!;
    return { color: blend(toneAt(point, out), hair[(column + Math.floor(row / 4) * 7) % columns]! > 0 ? 0xffffff : 0x4a3426, Math.abs(hair[(column + Math.floor(row / 4) * 7) % columns]!) * 0.12) };
  }, 80);
}

export function eyes(a: Carver, size: number, [x, y, z]: Vec, { iris = 0x3a2418, rim = 0x2b211c, lean = -0.35 }: { readonly iris?: number; readonly rim?: number; readonly lean?: number } = {}): void {
  for (const side of SIDES) {
    a.at([side * x, y, z], [0, 0, side * lean], () => {
      a.ball(size * 1.2, [side * -size * 0.16, 0, 0], rim, 2, { stretch: [0.55, 1.02, 0.98] });
      a.ball(size, [0, 0, 0], iris, 3, { stretch: [0.62, 1, 1], code: LACQUER_CODE });
      a.ball(size * 0.8, [side * size * 0.17, -size * 0.04, 0], INK, 2, { stretch: [0.62, 1, 1], code: LACQUER_CODE });
      a.ball(size * 0.27, [side * size * 0.52, -size * 0.36, size * 0.42], 0xffffff, 1, LIT);
      a.ball(size * 0.12, [side * size * 0.58, size * 0.3, -size * 0.32], 0xdfe8f2, 1, LIT);
    });
  }
}

export function speckle([x, y, z]: Vec, size: number, seed: number): number {
  const [u, v, w] = [x / size + seed * 3.1, y / size + seed * 1.7, z / size + seed];
  return (Math.sin(u * 1.9 + Math.sin(v * 1.3 + w) * 1.4) + Math.sin(v * 2.1 + Math.sin(w * 1.7 + u) * 1.2) + Math.sin(w * 1.6 + u * 0.7)) / 3;
}
