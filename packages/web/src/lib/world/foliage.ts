import type { LeafKind } from "./kitFormat.ts";
import { type Detail, type Plant, sizeStep } from "./plant.ts";
import { blend, mix, type Vec } from "./sculptor.ts";

export type Random = () => number;
export type Shades = readonly [number, number, number];

export interface Mass {
  readonly center: Vec;
  readonly radius: Vec;
}

export interface Foliage {
  readonly shades: Shades;
  readonly kind: LeafKind;
  readonly size: number;
  readonly cover: number;
  readonly flex: number;
}

export interface Fringe {
  readonly size: number;
  readonly drop: readonly [number, number];
  readonly columns: number;
  readonly floor: number;
}

interface Crown {
  readonly heart: Vec;
  readonly bottom: number;
  readonly height: number;
  readonly reach: number;
}

const GOLDEN = 2.39996;
const DETAIL_OF_LEAF: readonly Detail[] = [0, 2, 1, 2];
const BURIED = 0.72 * 0.72;
const HEART = 0.48;

export const GREENS = {
  oak: [0x21462f, 0x4d8238, 0xa9c95a],
  moss: [0x23492f, 0x468038, 0x9ec663],
  olive: [0x34502f, 0x6f8f3d, 0xc3cd6c],
  linden: [0x24502f, 0x5c943c, 0xbbd566],
  plane: [0x2b5234, 0x6b9a44, 0xc6d873],
  pine: [0x173a35, 0x2f6349, 0x7fa56a],
  willow: [0x33603a, 0x7ba346, 0xcadb78],
  gold: [0x6f6a2c, 0xb9a748, 0xecdb86],
  blossom: [0xa8647d, 0xe3a5b4, 0xfde9e6],
} as const satisfies Record<string, Shades>;

export function shadeAt(shades: Shades, light: number): number {
  const lit = Math.max(0, Math.min(1, light));
  const eased = lit < 0.5 ? 2 * lit * lit : 1 - 2 * (1 - lit) * (1 - lit);
  return eased < 0.5 ? blend(shades[0], shades[1], eased * 2) : blend(shades[1], shades[2], eased * 2 - 1);
}

function measureCrown(masses: readonly Mass[]): Crown {
  const middle = (axis: 0 | 1 | 2) => masses.reduce((sum, { center }) => sum + center[axis], 0) / masses.length;
  const heart: Vec = [middle(0), middle(1), middle(2)];
  const bottom = Math.min(...masses.map(({ center, radius }) => center[1] - radius[1]));
  return {
    heart,
    bottom,
    height: Math.max(...masses.map(({ center, radius }) => center[1] + radius[1])) - bottom,
    reach: Math.max(...masses.map(({ center, radius }) => Math.hypot(center[0] - heart[0], center[2] - heart[2]) + radius[0])),
  };
}

export function clothe(plant: Plant, masses: readonly Mass[], { shades, kind, size, cover, flex }: Foliage, rnd: Random): void {
  const { heart, bottom, height } = measureCrown(masses);
  const step = sizeStep(size);
  plant.wear("leafy");
  const around = new Float64Array(masses.length * 6);
  masses.forEach(({ center, radius }, i) => around.set([...center, 1 / radius[0], 1 / radius[1], 1 / radius[2]], i * 6));
  for (const { center: [cx, cy, cz], radius: [rx, ry, rz] } of masses) {
    plant.core.dome([cx, cy + ry * 0.1, cz], [rx * HEART, ry * HEART, rz * HEART], 4, 6, (up) => blend(shades[0], shades[1], 0.15 + up * 0.45), () => 1, -1, flex * 0.7);
  }
  masses.forEach(({ center: [cx, cy, cz], radius: [rx, ry, rz] }, own) => {
    const roof = masses.filter(({ center, radius }) => center[1] > cy + ry * 0.5 && Math.hypot(center[0] - cx, center[2] - cz) < radius[0]).length;
    const shelter = Math.min(0.24, roof * 0.12);
    const count = Math.round((cover * 4.19 * (rx * ry + ry * rz + rx * rz)) / (Math.PI * size * size));
    const turn = rnd() * 6.283;
    for (let i = 0; i < count; i += 1) {
      const up = 1 - (2 * (i + 0.5)) / count;
      if (up < -0.45 && rnd() < 0.3) continue;
      const flat = Math.sqrt(1 - up * up);
      const east = Math.cos(i * GOLDEN + turn) * flat;
      const south = Math.sin(i * GOLDEN + turn) * flat;
      const reach = mix(0.66, 1.04, Math.sqrt(rnd()));
      const x = cx + east * rx * reach;
      const y = cy + up * ry * reach;
      const z = cz + south * rz * reach;
      let isBuried = false;
      for (let at = 0; at < around.length && !isBuried; at += 6) {
        if (at === own * 6) continue;
        const dx = (x - around[at]!) * around[at + 3]!;
        const dy = (y - around[at + 1]!) * around[at + 4]!;
        const dz = (z - around[at + 2]!) * around[at + 5]!;
        isBuried = dx * dx + dy * dy + dz * dz < BURIED;
      }
      if (isBuried) continue;
      const ox = x - heart[0];
      const oy = (y - heart[1]) * 0.8;
      const oz = z - heart[2];
      const pull = 0.45 / Math.sqrt(ox * ox + oy * oy + oz * oz + 1e-6);
      const nx = east + ox * pull;
      const ny = up + oy * pull + 0.3;
      const nz = south + oz * pull;
      const scale = 127 / Math.sqrt(nx * nx + ny * ny + nz * nz);
      const rise = (y - bottom) / height;
      const light = 0.33 + 0.26 * rise + 0.33 * up + 0.5 * (reach - 0.86) - shelter + (rnd() - 0.5) * 0.2;
      const pick = rnd();
      plant.leaf(DETAIL_OF_LEAF[i % 4]!, kind, step + (pick > 0.78 ? 1 : pick < 0.3 * reach ? -1 : 0), x, y, z, nx * scale, ny * scale, nz * scale, shadeAt(shades, light), flex * mix(0.6, 1, rise));
    }
  });
}

export function shed(plant: Plant, masses: readonly Mass[], shades: Shades, petals: number, rnd: Random): void {
  for (let i = 0; i < petals; i += 1) {
    const { center, radius } = masses[i % masses.length]!;
    const angle = rnd() * 6.283;
    plant.petal(center[0] + Math.cos(angle) * radius[0], center[1] - radius[1] * 0.3, center[2] + Math.sin(angle) * radius[2], blend(shades[1], shades[2], rnd() * 0.7));
  }
}

export function drape(plant: Plant, masses: readonly Mass[], shades: Shades, { size, drop, columns, floor }: Fringe, rnd: Random): void {
  const { heart, reach } = measureCrown(masses);
  const step = sizeStep(size);
  for (const { center, radius } of masses) {
    const [ex, ez] = [center[0] - heart[0], center[2] - heart[2]];
    const lead = Math.atan2(ez, ex);
    const isOuter = Math.hypot(ex, ez) > reach * 0.25;
    const length = mix(drop[0], drop[1], rnd());
    for (let column = 0; column < columns; column += 1) {
      const spread = (column + 0.5) / columns - 0.5;
      const a = lead + spread * (isOuter ? 3.6 : 6.283) + (rnd() - 0.5) * 0.3;
      const east = Math.cos(a);
      const south = Math.sin(a);
      const out = mix(0.7, 1.04, rnd());
      const from = center[1] + radius[1] * 0.3;
      const hem = Math.max(floor + rnd() * 0.3, from - length * mix(0.6, 1, Math.cos(spread * Math.PI)) * mix(0.7, 1.15, rnd()));
      const links = Math.max(1, Math.round((from - hem) / (size * 1.25)));
      for (let link = 0; link < links; link += 1) {
        const t = (link + 0.5) / links;
        const swell = out * (1 + 0.16 * Math.sin(Math.min(1, t * 1.6) * 1.885));
        const light = 0.74 - 0.46 * t + 0.5 * (out - 0.86) + (rnd() - 0.5) * 0.2;
        const y = mix(from, hem, t);
        plant.leaf(DETAIL_OF_LEAF[(column + link * 2) % 4]!, "sprig", step - (rnd() < 0.3 ? 1 : 0), center[0] + east * radius[0] * swell, y, center[2] + south * radius[2] * swell, east * 119, 42, south * 119, shadeAt(shades, light), mix(0.35, 1, t));
      }
    }
  }
}
