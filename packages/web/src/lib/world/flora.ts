import type { PackedGeometry } from "./kitFormat.ts";
import { seeded } from "./random.ts";
import { along, blend, mix, Sculptor, unit, type Vec } from "./sculptor.ts";
import { SHRUB_RECIPES } from "./shrubs.ts";
import { growTree, streetTree, TREE_FORMS, treePit } from "./trees.ts";

const GOLDEN = 2.39996;

function blade(m: Sculptor, root: Vec, angle: number, height: number, width: number, lean: number, low: number, high: number): void {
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

function fern(): Sculptor {
  const m = new Sculptor();
  for (let i = 0; i < 9; i += 1) {
    const a = (i / 9) * Math.PI * 2 + (i % 2) * 0.2;
    const reach = i % 2 ? 0.62 : 0.5;
    const at = (t: number): Vec => [Math.cos(a) * reach * t, 0.44 * Math.sin(t * 2.3) * (i % 2 ? 0.8 : 1), Math.sin(a) * reach * t];
    for (let k = 1; k < 11; k += 1) {
      const t = k / 11;
      for (const side of [-1, 1]) {
        const out = a + side * 1.15;
        const size = 0.17 * Math.sin(Math.PI * (0.12 + t * 0.86));
        m.leaf(at(t), unit([Math.cos(out), -0.1, Math.sin(out)]), [0, 1, 0], size, 0.045, unit([Math.cos(a) * 0.4, 1, Math.sin(a) * 0.4]), 0x34572c, blend(0x5d8a3e, 0xa5bf66, t), 0.2 + 0.5 * t);
      }
    }
  }
  return m;
}

function reeds(): Sculptor {
  const m = new Sculptor();
  const rnd = seeded(12);
  for (let i = 0; i < 16; i += 1) {
    const a = rnd() * 6.283;
    const r = 0.22 * Math.sqrt(rnd());
    const root: Vec = [Math.cos(a) * r, -0.05, Math.sin(a) * r];
    if (i % 3) {
      blade(m, root, a, mix(0.7, 1.15, rnd()), 0.018, mix(0.12, 0.4, rnd()), 0x4c6632, 0x9dac60);
      continue;
    }
    const height = mix(0.95, 1.3, rnd());
    const tip: Vec = [root[0] * 1.5, height, root[2] * 1.5];
    m.tube([root, along(tip, [0, -1, 0], height * 0.5), tip], [0.01, 0.009, 0.006], 4, () => 0x7e8a4c, (ring) => ring * 0.35);
    m.tube([along(tip, [0, -1, 0], 0.24), along(tip, [0, -1, 0], 0.22), along(tip, [0, -1, 0], 0.05), along(tip, [0, -1, 0], 0.03)], [0.006, 0.026, 0.026, 0.006], 6, () => 0x6b4830, () => 0.7);
  }
  return m;
}

function lily(): Sculptor {
  const m = new Sculptor();
  for (const [x, z, r, turn] of [[0, 0, 0.3, 0.4], [0.42, 0.2, 0.2, 2.4], [-0.2, 0.42, 0.23, 4.4]] as const) {
    const heart = m.vertex([x, 0.006, z], [0, 1, 0], 0x587b3c);
    let last = -1;
    for (let i = 0; i <= 14; i += 1) {
      const a = turn + mix(0.24, 6.04, i / 14);
      const at = m.vertex([x + Math.cos(a) * r, 0.012, z + Math.sin(a) * r], [0, 1, 0], 0x8daa58);
      if (last >= 0) m.triangle(heart, at, last);
      last = at;
    }
  }
  for (let ring = 0; ring < 3; ring += 1) {
    for (let i = 0; i < 8; i += 1) {
      const a = (i / 8) * 6.283 + ring * 0.4;
      m.leaf([0.03, 0.02 + ring * 0.012, 0.02], unit([Math.cos(a), 0.35 + ring * 0.6, Math.sin(a)]), [0, 1, 0], 0.13 - ring * 0.022, 0.055, unit([Math.cos(a) * 0.4, 1, Math.sin(a) * 0.4]), 0xd9a7ae, 0xfaf0ea, 0);
    }
  }
  return m;
}

function rocks(seed: number, count: number): Sculptor {
  const m = new Sculptor();
  const rnd = seeded(seed);
  for (let i = 0; i < count; i += 1) {
    const size = i === 0 ? 0.52 : mix(0.2, 0.34, rnd());
    const a = i * 2.2 + rnd();
    const r = i === 0 ? 0 : 0.5;
    const [p, q] = [rnd() * 9, rnd() * 9];
    const tone = blend(0x9b968c, 0xb0a99c, rnd());
    m.dome([Math.cos(a) * r, size * 0.34, Math.sin(a) * r], [size, size * 0.74, size * mix(0.7, 0.95, rnd())], 7, 12, (up) => blend(blend(0x5d6b45, 0x77746c, Math.min(1, up * 2.4)), tone, up * 1.3), (n) => 0.88 + 0.15 * Math.sin(n[0] * 3 + p) * Math.sin(n[2] * 3.4 + q) + 0.07 * Math.sin(n[1] * 6 + p));
  }
  return m;
}

function mushrooms(): Sculptor {
  const m = new Sculptor();
  for (const [x, z, h, r] of [[0, 0, 0.3, 0.17], [0.2, 0.1, 0.19, 0.11], [-0.14, 0.17, 0.14, 0.085]] as const) {
    m.tube([[x, -0.02, z], [x, h * 0.5, z], [x, h, z]], [0.045, 0.034, 0.03], 8, () => 0xe8dfcf);
    m.dome([x, h - 0.02, z], [r, r * 0.68, r], 5, 14, (up) => blend(0x8f3e2e, 0xb9604a, up), () => 1, 0);
    m.tube([[x, h - 0.021, z], [x, h - 0.02, z]], [0.01, r], 14, () => 0xe3d7c2);
    for (let i = 0; i < 7; i += 1) {
      const a = i * GOLDEN;
      const t = 0.3 + (i / 7) * 0.5;
      const n: Vec = [Math.cos(a) * t, Math.sqrt(1 - t * t), Math.sin(a) * t];
      m.dome([x + n[0] * r, h - 0.02 + n[1] * r * 0.68, z + n[2] * r], [r * 0.1, r * 0.06, r * 0.1], 2, 6, () => 0xf0e8da);
    }
  }
  return m;
}

function logSeat(): Sculptor {
  const m = new Sculptor();
  const ends = [-0.82, -0.8, 0.8, 0.82].map((x): Vec => [x, 0.23, 0]);
  m.tube(ends, [0.22, 0.235, 0.225, 0.21], 12, (_, side) => blend(0x6b5140, 0x8a6b53, (side % 3) / 2));
  for (const [x, sign] of [[-0.821, -1], [0.821, 1]] as const) {
    for (const [r, tone] of [[0.21, 0xcaa67c], [0.15, 0xb58e66], [0.09, 0xd2b189]] as const) {
      const heart = m.vertex([x + sign * (0.22 - r) * 0.02, 0.23, 0], [sign, 0, 0], tone);
      const ring = Array.from({ length: 12 }, (_, i) => m.vertex([x + sign * (0.22 - r) * 0.02, 0.23 + Math.cos(i * 0.5236) * r, Math.sin(i * 0.5236) * r * sign], [sign, 0, 0], tone));
      for (let i = 0; i < 12; i += 1) m.triangle(heart, ring[i]!, ring[(i + 1) % 12]!);
    }
  }
  return m;
}

function petalDrift(): Sculptor {
  const m = new Sculptor();
  const rnd = seeded(61);
  for (let i = 0; i < 90; i += 1) {
    const along = (rnd() + rnd() - 1) * 1.5;
    const across = 0.34 * rnd() * rnd() * (1 - Math.abs(along) / 1.6) - 0.12;
    const [angle, size, y] = [rnd() * 6.283, mix(0.026, 0.05, rnd()), 0.012 + rnd() * 0.012];
    const corner = (turn: number, reach: number): Vec => [along + Math.cos(angle + turn) * size * reach, y, across + Math.sin(angle + turn) * size * reach];
    m.face([corner(0, 1), corner(-1.57, 0.6), corner(3.14, 1), corner(1.57, 0.6)], blend(0xe3a5b4, 0xfde9e6, rnd()));
  }
  return m;
}

const PLANTS: Readonly<Record<string, () => { build(): PackedGeometry }>> = {
  ...Object.fromEntries(Object.entries(TREE_FORMS).map(([name, form]) => [name, () => growTree(form)])),
  street_tree: streetTree,
  tree_pit: treePit,
  petal_drift: petalDrift,
  ...SHRUB_RECIPES,
  tulips_a: () => tulips([0xb9503f, 0xd98a4a, 0xe9c46a], 3),
  tulips_b: () => tulips([0xe9d9dc, 0xc78fa0, 0xa796cf], 5),
  lavender,
  fern,
  reeds,
  lily,
  rocks_a: () => rocks(4, 3),
  rocks_b: () => rocks(9, 1),
  mushrooms,
  log_seat: logSeat,
};

export const FLORA_RECIPES: Readonly<Record<string, () => PackedGeometry>> = Object.fromEntries(Object.entries(PLANTS).map(([name, grow]) => [name, () => grow().build()]));
