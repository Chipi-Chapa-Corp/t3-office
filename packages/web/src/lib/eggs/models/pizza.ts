import { Carver } from "../../world/carver.ts";
import { type Vec, blend } from "../../world/sculptor.ts";
import { TAU } from "../../world/shopJoinery.ts";

const SLICES = 8;
const LIFTED = 6;
const RADIUS = 0.62;
const [CHEESE, GOLDEN, BAKED, CRUST, CHAR, SALAMI, RIM, BASIL] = [0xf6c554, 0xeba93c, 0xd98a34, 0xd9964a, 0x9a5a26, 0xbf3524, 0x8f2018, 0x4c7a34] as const;
const ARC = 3;

function surfaceOf(slice: number): (reach: number, angle: number, lift?: number) => Vec {
  const isLifted = slice === LIFTED;
  return (reach, angle, lift = 0) => {
    const [x, y] = [Math.cos(angle) * reach, Math.sin(angle) * reach];
    const droop = -0.085 * (x * x) / (RADIUS * RADIUS) - 0.045 * (reach / RADIUS) ** 4 + 0.03;
    const rise = isLifted ? 0.03 + 0.17 * (reach / RADIUS) ** 1.4 : 0;
    const slide = isLifted ? 0.035 : 0;
    const middle = ((slice + 0.5) / SLICES) * TAU;
    return [x + Math.cos(middle) * slide, y + Math.sin(middle) * slide, droop + rise + lift];
  };
}

export function pizza(): Carver {
  const a = new Carver(9241, 0.12);
  for (let slice = 0; slice < SLICES; slice += 1) {
    const at = surfaceOf(slice);
    const gap = 0.006 + a.random() * 0.003;
    const [from, to] = [(slice / SLICES) * TAU, ((slice + 1) / SLICES) * TAU];
    const edge = (reach: number, side: number) => (side > 0 ? to : from) - (side * gap) / Math.max(0.06, reach);
    const middle = (from + to) / 2;
    const outline = (inset: number, lift: number): Vec[] => [
      at(0.02 + inset, middle, lift),
      ...[0.3, RADIUS - 0.02].map((reach) => at(reach, edge(reach - inset, -1) + inset / reach, lift)),
      ...[1, 2].map((step) => at(RADIUS - 0.02, from + ((to - from) * step) / ARC, lift)),
      ...[RADIUS - 0.02, 0.3].map((reach) => at(reach, edge(reach - inset, 1) - inset / reach, lift)),
    ];
    a.loft([[at(0.36, middle, -0.018)], outline(0, -0.014), outline(0, 0.002), outline(0.016, 0.016), [at(0.4, middle, 0.019)]], at(0.35, middle), (row) => ({ color: row < 2 ? BAKED : row === 2 ? GOLDEN : CHEESE }), 100);
    const crust = Array.from({ length: ARC + 3 }, (_, i): Vec[] => {
      const angle = edge(RADIUS, -1) + (edge(RADIUS, 1) - edge(RADIUS, -1)) * Math.max(0, Math.min(1, (i - 1) / ARC));
      if (i === 0 || i === ARC + 2) return [at(RADIUS + 0.01, angle, 0.008)];
      const puff = 0.036 + a.random() * 0.011;
      return Array.from({ length: 5 }, (__, k) => at(RADIUS + 0.018 + Math.cos((k / 5) * TAU) * (puff + 0.008), angle, 0.01 + Math.sin((k / 5) * TAU) * puff * 0.8));
    });
    const tone = blend(CRUST, CHAR, 0.15 + a.random() * 0.3);
    a.loft(crust, at(RADIUS + 0.015, middle, 0.01), (row, side) => ({ color: side > 2 ? CHAR : row < 3 ? tone : CRUST }), 100);
    const spots = slice % 2 ? [[0.42, 0.45]] : [[0.33, 0.6], [0.5, 0.3]];
    for (const [reach, share] of spots as [number, number][]) {
      const [x, y, z] = at(reach, from + (to - from) * share + (a.random() - 0.5) * 0.05, 0.0165);
      const [near, far] = [at(reach - 0.03, middle), at(reach + 0.03, middle)];
      const lean = Math.atan2(far[2] - near[2], 0.06);
      const size = 0.062 + a.random() * 0.012;
      a.at([x, y, z], [0, -lean * Math.cos(middle), 0], () => a.at([0, 0, 0], [lean * Math.sin(middle), 0, 0], () => {
        a.lathe([[size, -0.01], [size * 0.94, 0.0115], [0, 0.005]], [0, 0, 0], SALAMI, 8, { isOpen: true, smooth: 70, foot: RIM });
      }));
    }
    if (slice % 3 === 0) {
      const [x, y, z] = at(0.33, from + (to - from) * 0.78, 0.017);
      a.leaf(0.105, 0.062, [x, y, z], [0.18, 0, slice * 1.9], BASIL, 0x7fa94e, 0);
    }
  }
  const lifted = surfaceOf(LIFTED);
  for (const [neighbour, angle, sign] of [[LIFTED - 1, (LIFTED / SLICES) * TAU, 1], [LIFTED + 1, ((LIFTED + 1) / SLICES) * TAU, -1]] as const) {
    const still = surfaceOf(neighbour);
    for (const reach of [0.27, 0.45]) {
      const wide = 0.02 / reach;
      const [top, foot] = [lifted(reach, angle + sign * wide, 0.002), still(reach + 0.012, angle - sign * wide, 0.012)];
      const middle: Vec = [(top[0] + foot[0]) / 2, (top[1] + foot[1]) / 2, (top[2] + foot[2]) / 2 - 0.012];
      a.tube([top, middle, foot], 0.0045 + a.random() * 0.002, CHEESE, 4);
    }
  }
  return a;
}
