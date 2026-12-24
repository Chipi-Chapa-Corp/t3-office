import { clothe, type Foliage, GREENS, type Mass, type Random, shadeAt } from "./foliage.ts";
import type { LeafKind } from "./kitFormat.ts";
import { type Detail, Plant, sizeStep } from "./plant.ts";
import { seeded } from "./random.ts";
import { blend, mix, type Vec } from "./sculptor.ts";

interface Bloom {
  readonly colors: readonly [number, number];
  readonly kind: LeafKind;
  readonly size: number;
  readonly count: number;
}

interface ShrubForm {
  readonly seed: number;
  readonly foliage: Foliage;
  readonly stem: number;
  readonly spread: number;
  readonly height: number;
  readonly size: number;
  readonly count: number;
  readonly bloom?: Bloom;
}

const TERRACOTTA = 0xb9ae9c;
const EARTH = 0x4a3a2e;
const BLOOM_DETAILS: readonly Detail[] = [0, 1, 2];
const CLIPPED_DETAILS: readonly Detail[] = [0, 2, 1, 2];

function flower(plant: Plant, masses: readonly Mass[], { colors, kind, size, count }: Bloom, rnd: Random): void {
  const step = sizeStep(size);
  for (let i = 0; i < count; i += 1) {
    const { center, radius } = masses[i % masses.length]!;
    const a = rnd() * 6.283;
    const up = mix(0.1, 0.95, rnd());
    const out = Math.sqrt(1 - up * up);
    const [east, south] = [Math.cos(a) * out, Math.sin(a) * out];
    plant.leaf(BLOOM_DETAILS[i % 3]!, kind, step, center[0] + east * radius[0] * 1.06, center[1] + up * radius[1] * 1.08, center[2] + south * radius[2] * 1.06, east * 100, 60 + up * 60, south * 100, blend(colors[0], colors[1], up * 0.7 + rnd() * 0.3), 0.5);
  }
}

function growShrub({ seed, foliage, stem, spread, height, size, count, bloom }: ShrubForm): Plant {
  const plant = new Plant();
  const rnd = seeded(seed);
  const masses = Array.from({ length: count }, (_, i): Mass => {
    const isCrown = i % 3 === 2;
    const a = i * 2.4 + rnd() * 0.5;
    const out = spread * (isCrown ? 0.35 : mix(0.75, 1.05, rnd()));
    const r = size * mix(0.8, 1.15, rnd());
    return { center: [Math.cos(a) * out, height * (isCrown ? mix(0.68, 0.8, rnd()) : mix(0.4, 0.58, rnd())), Math.sin(a) * out], radius: [r, r * 0.8, r] };
  });
  plant.wear("smooth");
  for (const { center } of masses) {
    const a = Math.atan2(center[2], center[0]) + (rnd() - 0.5) * 0.7;
    const foot: Vec = [Math.cos(a) * 0.07, -0.05, Math.sin(a) * 0.07];
    const knee: Vec = [center[0] * 0.42, center[1] * 0.52, center[2] * 0.42];
    plant.core.tube([foot, knee, center], [0.026, 0.019, 0.009], 5, (_, side) => blend(stem, 0x2a2420, (side % 2) * 0.12), (ring) => ring * 0.2);
  }
  plant.wear(null);
  clothe(plant, masses, foliage, rnd);
  if (bloom) flower(plant, masses, bloom, rnd);
  return plant;
}

function clip(plant: Plant, reach: (x: number, y: number, z: number) => Vec, count: number, size: number, rnd: Random): void {
  const step = sizeStep(size);
  for (let i = 0; i < count; i += 1) {
    const up = 1 - (1.86 * (i + 0.5)) / count;
    const flat = Math.sqrt(1 - up * up);
    const [east, south] = [Math.cos(i * 2.39996) * flat, Math.sin(i * 2.39996) * flat];
    const [x, y, z] = reach(east, up, south);
    plant.leaf(CLIPPED_DETAILS[i % 4]!, "oval", step, x, y, z, east * 115, 20 + up * 105, south * 115, shadeAt(GREENS.moss, 0.5 + 0.36 * up + (rnd() - 0.5) * 0.26), 0.25);
  }
}

function hedge(): Plant {
  const plant = new Plant();
  const rnd = seeded(63);
  const half: Vec = [0.8, 0.4, 0.3];
  const toEdge = (x: number, y: number, z: number) => 1 / (Math.abs(x) ** 6 + Math.abs(y) ** 6 + Math.abs(z) ** 6) ** (1 / 6);
  plant.wear("smooth");
  for (const x of [-0.6, -0.2, 0.2, 0.6]) plant.core.tube([[x, -0.05, 0], [x + 0.05, 0.3, 0.04]], [0.025, 0.018], 5, () => 0x5b4a3c);
  plant.wear(null);
  const block = (x: number, y: number, z: number): Vec => {
    const k = toEdge(x, y, z) * mix(0.94, 1.02, rnd());
    return [x * half[0] * k, 0.42 + y * half[1] * k, z * half[2] * k];
  };
  clip(plant, block, 250, 0.14, rnd);
  plant.core.dome([0, 0.42, 0], [half[0] * 0.9, half[1] * 0.92, half[2] * 0.86], 6, 12, (up) => blend(GREENS.moss[0], GREENS.moss[1], up * 0.7), (n) => toEdge(...n));
  return plant;
}

function topiary(): Plant {
  const plant = new Plant();
  const rnd = seeded(9);
  plant.core.tube([[0, 0, 0], [0, 0.03, 0], [0, 0.42, 0], [0, 0.44, 0], [0, 0.5, 0]], [0.21, 0.23, 0.3, 0.33, 0.33], 14, () => TERRACOTTA);
  plant.core.tube([[0, 0.45, 0], [0, 0.451, 0]], [0.32, 0.01], 14, () => EARTH);
  plant.wear("smooth");
  plant.core.tube([[0, 0.44, 0], [0.012, 0.7, 0.01], [0, 1, 0]], [0.036, 0.028, 0.03], 7, () => 0x6a5747);
  plant.wear(null);
  const middle: Vec = [0, 1.22, 0];
  plant.core.dome(middle, [0.36, 0.36, 0.36], 6, 10, (up) => blend(GREENS.moss[0], GREENS.moss[1], up * 0.7));
  const ball = (x: number, y: number, z: number): Vec => {
    const r = mix(0.36, 0.42, rnd());
    return [middle[0] + x * r, middle[1] + y * r, middle[2] + z * r];
  };
  clip(plant, ball, 170, 0.14, rnd);
  return plant;
}

export const SHRUB_RECIPES = {
  bush_a: () => growShrub({ seed: 11, stem: 0x6b5545, spread: 0.46, height: 0.95, size: 0.33, count: 8, foliage: { shades: GREENS.oak, kind: "oval", size: 0.17, cover: 2, flex: 0.6 } }),
  bush_b: () => growShrub({ seed: 17, stem: 0x75604e, spread: 0.44, height: 0.95, size: 0.32, count: 8, foliage: { shades: GREENS.moss, kind: "oval", size: 0.17, cover: 1.8, flex: 0.6 }, bloom: { colors: [0xe0a9b4, 0xfbe9e4], kind: "petal", size: 0.1, count: 48 } }),
  hydrangea: () => growShrub({ seed: 29, stem: 0x7a6a50, spread: 0.42, height: 0.85, size: 0.32, count: 7, foliage: { shades: GREENS.linden, kind: "oval", size: 0.2, cover: 1.7, flex: 0.5 }, bloom: { colors: [0x7f8fd0, 0xd9dcf5], kind: "petal", size: 0.15, count: 30 } }),
  dogwood: () => growShrub({ seed: 41, stem: 0xa8402f, spread: 0.5, height: 1.55, size: 0.36, count: 9, foliage: { shades: GREENS.plane, kind: "oval", size: 0.2, cover: 1.6, flex: 0.85 } }),
  hedge,
  topiary,
} satisfies Readonly<Record<string, () => Plant>>;
