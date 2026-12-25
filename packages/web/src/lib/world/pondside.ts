import { GREENS, type Shades, shadeAt } from "./foliage.ts";
import { Plant } from "./plant.ts";
import { seeded } from "./random.ts";
import { along, blend, mix, Sculptor, unit, type Vec } from "./sculptor.ts";

const GOLDEN = 2.39996;
const TAU = Math.PI * 2;
const WITHERED: Shades = [0x5a4128, 0x94713f, 0xc9a868];
const FERN = { fronds: 12, withered: 2, pairs: 14, bare: 0.14 } as const;
const REED = { leaves: 30, spread: 0.24, heads: 6 } as const;
const PADS = [[0, 0, 0.3, 0.4, 0.008], [0.43, 0.2, 0.2, 2.4, 0.012], [-0.2, 0.42, 0.23, 4.4, 0.014], [0.2, 0.43, 0.13, 5.6, 0.01], [-0.36, 0.08, 0.15, 3.1, 0.018]] as const;
const PAD_SIDES = 18;

interface Frond {
  readonly angle: number;
  readonly reach: number;
  readonly rise: number;
  readonly width: number;
  readonly shades: Shades;
}

function unrollFrond(plant: Plant, { angle, reach, rise, width, shades }: Frond): void {
  const [east, south] = [Math.cos(angle), Math.sin(angle)];
  const at = (t: number): Vec => {
    const out = 0.03 + reach * t ** 1.3;
    return [east * out, rise * Math.sin(t * 2.2) - 0.02, south * out];
  };
  plant.trim.tube([0, 0.4, 1].map(at), [0.009, 0.006, 0.002], 3, (ring) => blend(shades[1], shades[2], ring / 2), (ring) => ring * 0.3);
  const outward: Vec = [east * 0.35, 1, south * 0.35];
  for (let k = 0; k < FERN.pairs; k += 1) {
    const t = mix(FERN.bare, 0.98, k / (FERN.pairs - 1));
    const layer = k % 2 ? plant.trim : plant.core;
    const [low, high, sway] = [shadeAt(shades, 0.32 + 0.3 * t), shadeAt(shades, 0.62 + 0.34 * t), 0.12 + 0.5 * t];
    const half = 0.043 - 0.021 * t;
    const behind = layer.vertex(at(t - half), unit(outward), low, sway);
    const before = layer.vertex(at(t + half), unit(outward), low, sway);
    const root = at(t);
    const next = at(t + 0.02);
    const ahead = unit([next[0] - root[0], next[1] - root[1], next[2] - root[2]]);
    const length = width * Math.min(1, 0.45 + (t - FERN.bare) * 2.6) * (1 - t) ** 0.62 + 0.02;
    for (const side of [-1, 1]) {
      const across: Vec = [-south * side, 0, east * side];
      const out = unit([across[0] + ahead[0] * 0.42, ahead[1] * 0.42 - 0.2, across[2] + ahead[2] * 0.42]);
      const tip = layer.vertex(along(root, out, length), unit(along(outward, across, 0.45)), high, sway);
      layer.triangle(tip, side > 0 ? behind : before, side > 0 ? before : behind);
    }
  }
}

function crozier(plant: Plant, angle: number, height: number): void {
  const [east, south] = [Math.cos(angle), Math.sin(angle)];
  const curl = Array.from({ length: 7 }, (_, i): Vec => {
    const turn = i * 1.05;
    const radius = 0.034 * (1 - i / 9);
    const out = 0.05 + 0.034 - Math.cos(turn) * radius;
    return [east * out, height + Math.sin(turn) * radius, south * out];
  });
  plant.trim.tube([[east * 0.03, -0.02, south * 0.03], ...curl], [0.01, ...curl.map((_, i) => 0.0095 - i * 0.0006)], 3, (ring) => blend(0x7d6136, 0xb5c768, ring / 4), () => 0.25);
}

function fern(): Plant {
  const plant = new Plant();
  const rnd = seeded(23);
  for (let i = 0; i < FERN.fronds; i += 1) {
    const isInner = i % 3 === 0;
    unrollFrond(plant, {
      angle: (i / FERN.fronds) * TAU + (rnd() - 0.5) * 0.3,
      reach: (isInner ? 0.4 : 0.62) * mix(0.88, 1.08, rnd()),
      rise: (isInner ? 0.56 : 0.4) * mix(0.85, 1.1, rnd()),
      width: mix(0.17, 0.21, rnd()),
      shades: GREENS[i % 3 === 1 ? "plane" : "linden"],
    });
  }
  for (let i = 0; i < FERN.withered; i += 1) unrollFrond(plant, { angle: 1.1 + i * 2.7, reach: 0.6, rise: 0.11, width: 0.13, shades: WITHERED });
  for (let i = 0; i < 3; i += 1) crozier(plant, 0.7 + i * 2.2, mix(0.17, 0.27, rnd()));
  return plant;
}

interface Strap {
  readonly root: Vec;
  readonly angle: number;
  readonly height: number;
  readonly lean: number;
  readonly fold: number;
  readonly tones: readonly [number, number];
}

function strap(m: Sculptor, { root, angle, height, lean, fold, tones: [low, high] }: Strap): void {
  const [east, south] = [Math.cos(angle), Math.sin(angle)];
  const upTo = (t: number): Vec => [root[0] + east * lean * t * t, root[1] + height * t, root[2] + south * lean * t * t];
  const at = (t: number): Vec => {
    const knee = upTo(Math.min(t, fold));
    const past = Math.max(0, t - fold) * height;
    return [knee[0] + east * past * 0.62, knee[1] - past * 0.72, knee[2] + south * past * 0.62];
  };
  let last: readonly number[] = [];
  for (const t of [0, fold * 0.5, fold - 0.03, fold + 0.03, 1].filter((t) => t <= 1)) {
    const turn = angle + Math.PI / 2 + t * 0.7;
    const across: Vec = [Math.cos(turn), 0, Math.sin(turn)];
    const front: Vec = [-across[2], 0.35, across[0]];
    const half = 0.017 * (1 - t ** 4) + 0.001;
    const tone = blend(low, high, t);
    const middle = along(at(t), front, -half * 0.45);
    const row = [
      m.vertex(along(at(t), across, half), unit(along(front, across, -0.55)), blend(tone, 0xffffff, 0.08), 0.08 + 0.5 * t),
      m.vertex(middle, unit(front), blend(tone, 0x1f3320, 0.22), 0.08 + 0.5 * t),
      m.vertex(along(at(t), across, -half), unit(along(front, across, 0.55)), tone, 0.08 + 0.5 * t),
    ];
    for (let i = 0; i < last.length - 1; i += 1) {
      m.triangle(last[i]!, row[i]!, row[i + 1]!);
      m.triangle(last[i]!, row[i + 1]!, last[i + 1]!);
    }
    last = row;
  }
}

function bulrush(m: Sculptor, root: Vec, height: number, isShedding: boolean): void {
  const at = (y: number): Vec => [root[0] * (1 + 0.6 * (y / height)), y, root[2] * (1 + 0.6 * (y / height))];
  const [bottom, top] = [height - 0.31, height - 0.13];
  m.tube([root, at(height * 0.5), at(height)], [0.009, 0.0075, 0.003], 4, (ring) => blend(0x5f7a3c, 0xb0a860, ring / 2), (ring) => ring * 0.28);
  const velvet = [0, 0.07, 0.4, 0.92, 1];
  m.tube(velvet.map((t) => at(mix(bottom, top, t))), [0.006, 0.021, 0.026, 0.022, 0.005], 8, (ring, side) => blend(blend(0x4b2d1c, 0x8d5c36, ring / 4), 0xb98352, side % 3 ? 0 : 0.25), () => 0.45);
  m.tube([0.015, 0.035, 0.125].map((up) => at(top + up)), [0.004, 0.0095, 0.002], 4, (ring) => blend(0xb08a45, 0xe5cb85, ring / 2), () => 0.5);
  if (isShedding) m.dome(along(at(mix(bottom, top, 0.8)), [1, 0, 0], 0.008), [0.036, 0.06, 0.034], 5, 8, (up) => blend(0xc3a67c, 0xf4e8cf, up), (n) => 0.86 + 0.2 * Math.sin(n[0] * 11 + n[1] * 7) * Math.sin(n[2] * 9), -1, 0.5);
}

function reeds(): Sculptor {
  const m = new Sculptor();
  const rnd = seeded(12);
  const rootAt = (i: number, count: number): Vec => {
    const r = REED.spread * Math.sqrt((i + 0.4) / count);
    return [Math.cos(i * GOLDEN) * r, -0.05, Math.sin(i * GOLDEN) * r];
  };
  for (let i = 0; i < REED.leaves; i += 1) {
    const isDry = i % 7 === 6;
    strap(m, {
      root: rootAt(i, REED.leaves),
      angle: i * GOLDEN + (rnd() - 0.5) * 0.8,
      height: (isDry ? 0.7 : 1.2) * mix(0.72, 1.08, rnd()),
      lean: mix(0.08, 0.3, rnd()),
      fold: isDry ? 0.45 : i % 4 === 1 ? mix(0.62, 0.8, rnd()) : 1,
      tones: isDry ? [0x8a7142, 0xd8bd7e] : [0x3f6236, i % 2 ? 0x9db861 : 0x7ea356],
    });
  }
  for (let i = 0; i < REED.heads; i += 1) {
    const [x, y, z] = rootAt(i, REED.heads);
    bulrush(m, [x * 0.8, y, z * 0.8], mix(1.12, 1.46, rnd()), i === 4);
  }
  return m;
}

function pad(m: Sculptor, [x, z, r, turn, y]: (typeof PADS)[number]): void {
  const heart = m.vertex([x, y, z], [0, 1, 0], 0xc3cf86);
  const rings = [[0.55, 0, 0x4d8046], [0.94, 0.002, 0x6f9f4c], [1, 0.012, 0xa06a4c]] as const;
  let last: readonly number[] = [];
  for (let i = 0; i <= PAD_SIDES; i += 1) {
    const share = i / PAD_SIDES;
    const a = turn + mix(0.2, TAU - 0.2, share);
    const [east, south] = [Math.cos(a), Math.sin(a)];
    const curl = 1 + 1.6 * Math.max(0, Math.cos(a - turn - 2.2)) ** 3;
    const lobe = 1 - 0.1 * Math.abs(share * 2 - 1) ** 12;
    const row = rings.map(([out, lift, tone], ring) =>
      m.vertex([x + east * r * out * lobe, y + lift * curl, z + south * r * out * lobe], unit([-east * ring * 0.16, 1, -south * ring * 0.16]), ring < 2 && i % 2 === 0 ? blend(tone, 0xd4dc90, 0.34) : tone),
    );
    if (last.length > 0) {
      m.triangle(heart, row[0]!, last[0]!);
      for (let ring = 0; ring < rings.length - 1; ring += 1) {
        m.triangle(last[ring]!, row[ring]!, row[ring + 1]!);
        m.triangle(last[ring]!, row[ring + 1]!, last[ring + 1]!);
      }
    }
    last = row;
  }
}

function lilyFlower(m: Sculptor, [x, y, z]: Vec): void {
  for (const [ring, { petals, rise, length, low, high }] of [
    { petals: 5, rise: 0.12, length: 0.13, low: 0x6f8f4a, high: 0xd7b4b4 },
    { petals: 9, rise: 0.34, length: 0.135, low: 0xdf9fb0, high: 0xfbe9ea },
    { petals: 8, rise: 0.8, length: 0.12, low: 0xeab4c0, high: 0xfff4f0 },
    { petals: 7, rise: 1.7, length: 0.095, low: 0xf2c6cc, high: 0xfffaf4 },
  ].entries()) {
    for (let i = 0; i < petals; i += 1) {
      const a = (i / petals) * TAU + ring * 0.5;
      const [east, south] = [Math.cos(a), Math.sin(a)];
      m.leaf([x + east * 0.012, y + ring * 0.006, z + south * 0.012], unit([east, rise, south]), unit([-east * rise, 1, -south * rise]), length, 0.05, unit([east * 0.35, 1, south * 0.35]), low, high, 0);
    }
  }
  m.dome([x, y + 0.026, z], [0.017, 0.012, 0.017], 2, 7, () => 0xe0982f, () => 1, 0);
  for (let i = 0; i < 11; i += 1) {
    const [east, south] = [Math.cos(i * GOLDEN), Math.sin(i * GOLDEN)];
    m.leaf([x + east * 0.012, y + 0.026, z + south * 0.012], unit([east * 0.5, 1, south * 0.5]), [-east, 0.4, -south], 0.034, 0.009, [0, 1, 0], 0xe39a2c, 0xffdf7c, 0);
  }
}

function lily(): Sculptor {
  const m = new Sculptor();
  for (const leaf of PADS) pad(m, leaf);
  lilyFlower(m, [0.09, 0.022, 0.24]);
  const bud: Vec = [-0.33, 0.06, 0.27];
  m.tube([[bud[0], -0.04, bud[2]], bud], [0.008, 0.008], 5, () => 0x7c6a3e);
  for (let i = 0; i < 5; i += 1) {
    const a = (i / 5) * TAU;
    m.leaf(along(bud, [Math.cos(a), 0, Math.sin(a)], 0.014), unit([Math.cos(a) * -0.16, 1, Math.sin(a) * -0.16]), [Math.cos(a), 0, Math.sin(a)], 0.078, 0.034, unit([Math.cos(a), 0.5, Math.sin(a)]), 0x5f8044, i % 2 ? 0xf0c3cb : 0x8fa95c, 0);
  }
  return m;
}

export const PONDSIDE_RECIPES = { fern, reeds, lily } as const;
