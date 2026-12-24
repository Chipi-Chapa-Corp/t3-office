import type { Carver } from "../../world/carver.ts";
import { blend, type Vec } from "../../world/sculptor.ts";
import { BRASS } from "../../world/shopJoinery.ts";
import { GLASS, GLAZED, POLISHED, THICK_GLASS } from "./palette.ts";
import { COIL, coilAt, RING } from "./sizes.ts";

const RIM = 1.75;
const FACETS = 8;
const THICK = 0.1;

function toneOf(column: number): number {
  const isInside = column > FACETS;
  if (column === FACETS || column > FACETS * 2) return THICK_GLASS;
  const fromTheRim = Math.min(column % (FACETS + 1), FACETS - 1 - (column % (FACETS + 1)));
  return blend(blend(GLASS, 0xffffff, isInside ? 0.25 : 0), THICK_GLASS, fromTheRim === 0 ? 0.45 : 0.08);
}

export function slide(a: Carver, steps: number, hoops: number): void {
  const at = (share: number): Vec => {
    const [across, up, out] = coilAt(share);
    return [across, RING.out - out, up];
  };
  const across = (share: number, radius: number, angle: number): Vec => {
    const [from, to, [x, y, z]] = [at(Math.max(0, share - 0.001)), at(Math.min(1, share + 0.001)), at(share)];
    const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
    const [nx, ny] = [(from[1] - to[1]) / length, (to[0] - from[0]) / length];
    return [x + nx * Math.sin(angle) * radius, y + ny * Math.sin(angle) * radius, z - Math.cos(angle) * radius];
  };
  const angles = Array.from({ length: FACETS + 1 }, (_, i) => -RIM + (i / FACETS) * RIM * 2);
  const { tube } = COIL;
  const profile = [...angles.map((angle) => [tube, angle] as const), ...angles.toReversed().map((angle) => [tube * (1 - THICK), angle] as const), [tube, -RIM] as const];
  const shares = Array.from({ length: steps + 1 }, (_, i) => i / steps);
  a.sheet(shares.map((share) => profile.map(([radius, angle]) => across(share, radius, angle))), at(0.5), (_, column) => ({ color: toneOf(column), code: GLAZED.code }), 60);
  for (const side of [-1, 1]) a.tube(shares.map((share) => across(share, tube, side * RIM)), 0.0045, BRASS, 6, POLISHED);
  for (let i = 0; i <= hoops; i += 1) a.tube(Array.from({ length: 7 }, (_, k) => across(i / hoops, tube, RIM + (k / 6) * (Math.PI - RIM) * 2)), 0.004, BRASS, 6, POLISHED);
}
