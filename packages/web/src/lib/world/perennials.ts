import { seeded } from "./random.ts";
import { along, blend, mix, Sculptor, unit, type Vec } from "./sculptor.ts";

const GOLDEN = 2.39996;
const GREY_LEAF = [0x6d8f72, 0xaac4a2] as const;
const FRESH_LEAF = [0x3f6a34, 0x8fb457] as const;
const STEM = 0x6f8c4a;

export function blade(m: Sculptor, root: Vec, angle: number, height: number, width: number, lean: number, low: number, high: number): void {
  const side: Vec = [-Math.sin(angle), 0, Math.cos(angle)];
  const normal = unit([Math.cos(angle) * 0.5, 0.8, Math.sin(angle) * 0.5]);
  let last: readonly [number, number] | null = null;
  for (let k = 0; k <= 3; k += 1) {
    const t = k / 3;
    const p: Vec = [root[0] + Math.cos(angle) * lean * t * t, root[1] + height * (t - 0.18 * t * t * lean), root[2] + Math.sin(angle) * lean * t * t];
    const w = width * (1 - t * t) + 0.002;
    const row = [m.vertex(along(p, side, w), normal, blend(low, high, t), 0.12 + 0.6 * t), m.vertex(along(p, side, -w), normal, blend(low, high, t), 0.12 + 0.6 * t)] as const;
    if (last) {
      m.triangle(last[0], row[0], row[1]);
      m.triangle(last[0], row[1], last[1]);
    }
    last = row;
  }
}

interface Mound {
  readonly leaves: number;
  readonly height: number;
  readonly spread: number;
  readonly length: number;
  readonly width: number;
  readonly tones: readonly [number, number];
}

interface Stalk {
  readonly angle: number;
  readonly height: number;
  readonly at: (t: number) => Vec;
}

interface Clump {
  readonly seed: number;
  readonly count: number;
  readonly spread: number;
  readonly lean: number;
  readonly heights: readonly [number, number];
}

function clump({ seed, count, spread, lean, heights }: Clump): Stalk[] {
  const rnd = seeded(seed);
  return Array.from({ length: count }, (_, i): Stalk => {
    const angle = i * GOLDEN + rnd() * 0.4;
    const r = spread * Math.sqrt((i + 0.4) / count);
    const height = mix(heights[0], heights[1], rnd());
    const out = lean * (0.3 + r / spread);
    return { angle, height, at: (t) => [Math.cos(angle) * (r + out * t * t), height * t - 0.02, Math.sin(angle) * (r + out * t * t)] };
  });
}

function stem(m: Sculptor, { at }: Stalk, to: number, thick: number, color = STEM): void {
  m.tube([at(0), at(to * 0.55), at(to)], [thick, thick * 0.85, thick * 0.7], 3, () => color, (ring) => ring * 0.25);
}

function tuft(m: Sculptor, count: number, height: number, width: number, lean: number, [low, high]: readonly [number, number]): void {
  for (let i = 0; i < count; i += 1) {
    const angle = i * GOLDEN;
    const short = 0.7 + 0.3 * ((i * 0.618) % 1);
    blade(m, [Math.cos(angle) * 0.03, -0.02, Math.sin(angle) * 0.03], angle, height * short, width, lean * short, low, high);
  }
}

function tulips(colors: readonly number[], seed: number): Sculptor {
  const m = new Sculptor();
  const rnd = seeded(seed);
  for (let i = 0; i < 9; i += 1) {
    const a = i * GOLDEN;
    const r = 0.1 * Math.sqrt(i);
    const root: Vec = [Math.cos(a) * r, -0.02, Math.sin(a) * r];
    const height = mix(0.34, 0.5, rnd());
    const head: Vec = [root[0] * 1.25, height, root[2] * 1.25];
    m.tube([root, [root[0] * 1.1, height * 0.5, root[2] * 1.1], head], [0.012, 0.01, 0.01], 4, () => 0x5b7d3a, (ring) => ring * 0.2);
    for (let k = 0; k < 2; k += 1) blade(m, root, a + k * 2.6 + rnd(), height * 0.72, 0.03, 0.12, 0x3c5f2e, 0x7f9f55);
    const color = colors[i % colors.length]!;
    m.dome([head[0], head[1] + 0.045, head[2]], [0.044, 0.066, 0.044], 4, 7, (up) => blend(blend(color, 0x4a2a22, 0.3), color, up * 1.4), (n) => (n[1] > 0.6 ? 0.8 : 1), -1, 0.45);
  }
  return m;
}

function lavender(): Sculptor {
  const m = new Sculptor();
  const rnd = seeded(31);
  for (let i = 0; i < 17; i += 1) {
    const a = i * GOLDEN;
    const r = 0.058 * Math.sqrt(i);
    const lean = 0.12 + r * 0.7;
    const height = mix(0.36, 0.56, rnd());
    const at = (t: number): Vec => [Math.cos(a) * (r + lean * t * t), height * t - 0.02, Math.sin(a) * (r + lean * t * t)];
    m.tube([at(0), at(0.55), at(1)], [0.007, 0.006, 0.005], 3, () => 0x748a5c, (ring) => ring * 0.3);
    for (let k = 0; k < 5; k += 1) {
      const t = 0.6 + k * 0.09;
      m.dome(at(t), [0.021 - k * 0.0022, 0.026, 0.021 - k * 0.0022], 2, 5, (up) => blend(0x5a4a86, 0xa796cf, up * 0.7 + k * 0.06), () => 1, -1, 0.5 + k * 0.05);
    }
  }
  for (let i = 0; i < 12; i += 1) blade(m, [0, 0, 0], i * 0.55, 0.22, 0.012, 0.18, 0x5c7350, 0x92a67d);
  return m;
}

function mound(m: Sculptor, { leaves, height, spread, length, width, tones: [low, high] }: Mound): void {
  for (let i = 0; i < leaves; i += 1) {
    const outer = (i + 0.5) / leaves;
    const angle = i * GOLDEN;
    const [x, z] = [Math.cos(angle), Math.sin(angle)];
    const r = spread * Math.sqrt(outer);
    const rise = height * (1 - outer * outer);
    const direction = unit([x, 1.1 - outer, z]);
    const size = 0.8 + 0.4 * ((i * 0.618) % 1);
    m.leaf([x * r * 0.6, rise * 0.6, z * r * 0.6], direction, [-x * 0.3, 1, -z * 0.3], length * size, width * size, unit([x * (0.3 + outer), 1, z * (0.3 + outer)]), blend(low, high, 0.35 * (1 - outer)), high, 0.15 + 0.3 * (1 - outer));
  }
}

function floret(m: Sculptor, root: Vec, out: Vec, length: number, width: number, low: number, high: number, sway: number): void {
  m.leaf(root, out, Math.abs(out[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], length, width, out, low, high, sway);
}

function spire(m: Sculptor, stalk: Stalk, from: number, whorls: number, petals: number, length: number, rise: number, low: number, high: number): void {
  for (let k = 0; k < whorls; k += 1) {
    const up = k / (whorls - 1);
    const root = stalk.at(mix(from, 0.97, up));
    const reach = length * (1 - 0.6 * up);
    for (let i = 0; i < petals; i += 1) {
      const angle = (i / petals) * Math.PI * 2 + k * 0.9 + stalk.angle;
      floret(m, root, unit([Math.cos(angle), rise + up, Math.sin(angle)]), reach, reach * 0.72, blend(low, high, up * 0.5), blend(low, high, 0.45 + up * 0.55), 0.35 + up * 0.35);
    }
  }
}

function salvia(): Sculptor {
  const m = new Sculptor();
  mound(m, { leaves: 34, height: 0.3, spread: 0.3, length: 0.17, width: 0.075, tones: GREY_LEAF });
  for (const stalk of clump({ seed: 41, count: 16, spread: 0.2, lean: 0.12, heights: [0.48, 0.7] })) {
    stem(m, stalk, 0.92, 0.007, 0x7a68b4);
    spire(m, stalk, 0.4, 8, 4, 0.066, 0.6, 0x5a45b0, 0xb8a4f2);
  }
  return m;
}

function echinacea(): Sculptor {
  const m = new Sculptor();
  mound(m, { leaves: 36, height: 0.4, spread: 0.3, length: 0.2, width: 0.085, tones: FRESH_LEAF });
  for (const stalk of clump({ seed: 43, count: 11, spread: 0.24, lean: 0.12, heights: [0.52, 0.84] })) {
    stem(m, stalk, 1, 0.01);
    const [x, y, z] = stalk.at(1);
    for (let k = 0; k < 9; k += 1) {
      const a = (k / 9) * Math.PI * 2 + stalk.angle;
      const out: Vec = [Math.cos(a), 0, Math.sin(a)];
      m.leaf([x + out[0] * 0.024, y, z + out[2] * 0.024], unit([out[0], -0.3, out[2]]), [0, 1, 0], 0.088, 0.05, unit([out[0] * 0.5, 0.85, out[2] * 0.5]), 0xc2568a, 0xf4aecb, 0.5);
    }
    m.dome([x, y + 0.004, z], [0.036, 0.04, 0.036], 3, 6, (up) => blend(0x8a3f22, 0xef9a3d, up), () => 1, -0.2, 0.5);
  }
  return m;
}

function allium(): Sculptor {
  const m = new Sculptor();
  mound(m, { leaves: 18, height: 0.24, spread: 0.22, length: 0.34, width: 0.05, tones: GREY_LEAF });
  tuft(m, 30, 0.5, 0.012, 0.3, FRESH_LEAF);
  for (const stalk of clump({ seed: 47, count: 7, spread: 0.13, lean: 0.06, heights: [0.6, 0.94] })) {
    stem(m, stalk, 1, 0.01);
    const [x, y, z] = stalk.at(1);
    const heart: Vec = [x, y + 0.05, z];
    m.dome(heart, [0.058, 0.058, 0.058], 4, 7, (up) => blend(0x5f3a90, 0xa06fd0, up), () => 1, -1, 0.5);
    for (let i = 0; i < 40; i += 1) {
      const up = 1 - (2 * (i + 0.5)) / 40;
      const flat = Math.sqrt(1 - up * up);
      const out: Vec = [Math.cos(i * GOLDEN) * flat, up, Math.sin(i * GOLDEN) * flat];
      floret(m, along(heart, out, 0.045), out, 0.056, 0.042, 0x8552b4, blend(0xb27fd8, 0xe9c6f6, up * 0.5 + 0.5), 0.5);
    }
  }
  return m;
}

function yarrow(): Sculptor {
  const m = new Sculptor();
  mound(m, { leaves: 40, height: 0.32, spread: 0.3, length: 0.2, width: 0.045, tones: GREY_LEAF });
  for (const [i, stalk] of clump({ seed: 53, count: 13, spread: 0.25, lean: 0.12, heights: [0.42, 0.66] }).entries()) {
    stem(m, stalk, 1, 0.009);
    const [x, y, z] = stalk.at(1);
    const size = 0.066 + 0.03 * ((i * 0.618) % 1);
    m.dome([x, y - 0.012, z], [size, 0.034, size], 3, 8, (up) => blend(0xc08a2c, 0xffe07a, up * 1.1), (n) => 0.9 + 0.2 * Math.sin(n[0] * 9) * Math.sin(n[2] * 9), -0.35, 0.5);
  }
  return m;
}

function sedum(): Sculptor {
  const m = new Sculptor();
  mound(m, { leaves: 42, height: 0.27, spread: 0.29, length: 0.12, width: 0.085, tones: GREY_LEAF });
  for (const [i, stalk] of clump({ seed: 59, count: 15, spread: 0.25, lean: 0.06, heights: [0.29, 0.4] }).entries()) {
    stem(m, stalk, 1, 0.01, 0x87a878);
    const [x, y, z] = stalk.at(1);
    const size = 0.056 + 0.026 * ((i * 0.618) % 1);
    m.dome([x, y - 0.01, z], [size, 0.036, size], 3, 8, (up) => blend(0xa84a66, 0xf2acb6, up), (n) => 0.9 + 0.18 * Math.sin(n[0] * 8 + 1) * Math.sin(n[2] * 8), -0.4, 0.3);
  }
  return m;
}

function astilbe(): Sculptor {
  const m = new Sculptor();
  mound(m, { leaves: 40, height: 0.36, spread: 0.32, length: 0.18, width: 0.085, tones: [0x2f5a34, 0x7da957] });
  for (const stalk of clump({ seed: 61, count: 10, spread: 0.18, lean: 0.12, heights: [0.52, 0.78] })) {
    stem(m, stalk, 0.92, 0.008, 0xb56f86);
    spire(m, stalk, 0.52, 8, 5, 0.1, 0.7, 0xc65f8c, 0xfcd6e2);
  }
  return m;
}

function featherReed(): Sculptor {
  const m = new Sculptor();
  tuft(m, 44, 0.78, 0.011, 0.34, [0x55752f, 0xb9c566]);
  for (const stalk of clump({ seed: 67, count: 18, spread: 0.13, lean: 0.17, heights: [1.12, 1.5] })) {
    stem(m, stalk, 0.72, 0.006, 0xb59d62);
    m.tube([0.66, 0.74, 0.84, 1].map(stalk.at), [0.003, 0.014, 0.011, 0.001], 4, (ring) => blend(0xc79a5c, 0xf6e0b0, ring / 3), (ring) => 0.55 + ring * 0.12);
  }
  return m;
}

function moorGrass(): Sculptor {
  const m = new Sculptor();
  tuft(m, 54, 0.46, 0.009, 0.36, [0x5c7d35, 0xcfd277]);
  for (const stalk of clump({ seed: 71, count: 16, spread: 0.1, lean: 0.3, heights: [0.56, 0.8] })) {
    stem(m, stalk, 0.8, 0.004, 0xbfae6c);
    m.tube([0.72, 0.82, 0.92, 1].map(stalk.at), [0.003, 0.01, 0.008, 0.002], 3, (ring) => blend(0x8d6478, 0xd8b4ac, ring / 3), (ring) => 0.6 + ring * 0.1);
  }
  return m;
}

export const PERENNIAL_RECIPES = {
  tulips_a: () => tulips([0xb9503f, 0xd98a4a, 0xe9c46a], 3),
  tulips_b: () => tulips([0xe9d9dc, 0xc78fa0, 0xa796cf], 5),
  lavender,
  salvia,
  echinacea,
  allium,
  yarrow,
  sedum,
  astilbe,
  feather_reed: featherReed,
  moor_grass: moorGrass,
} as const;
