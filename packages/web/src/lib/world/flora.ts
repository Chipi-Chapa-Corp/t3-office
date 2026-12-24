import type { PackedGeometry } from "./kitFormat.ts";
import { seeded } from "./random.ts";
import { along, blend, cross, mix, Sculptor, unit, type Vec } from "./sculptor.ts";

type Random = () => number;
type Shades = readonly [number, number, number];

interface Blob {
  readonly center: Vec;
  readonly radius: Vec;
}

interface Foliage {
  readonly shades: Shades;
  readonly size: number;
  readonly density: number;
  readonly sway: number;
  readonly square?: number;
}

const GOLDEN = 2.39996;
const BARK = 0x5e4636;
const GREENS = {
  oak: [0x2f5227, 0x5f8f3a, 0xb4cc66],
  moss: [0x2c4f2d, 0x528342, 0xa3c069],
  olive: [0x475726, 0x7d9140, 0xc4c872],
  pine: [0x1b3a30, 0x2f5d48, 0x6d9468],
  willow: [0x35582a, 0x68923d, 0xaec766],
  amber: [0x8a4a22, 0xc67a34, 0xecb765],
  gold: [0x866a28, 0xc59f40, 0xeed27c],
  blossom: [0xb0707f, 0xe0adb6, 0xfbe6e3],
} as const satisfies Record<string, Shades>;

function around(i: number, count: number, turn: number): Vec {
  const y = 1 - (2 * (i + 0.5)) / count;
  const flat = Math.sqrt(1 - y * y);
  return [Math.cos(i * GOLDEN + turn) * flat, y, Math.sin(i * GOLDEN + turn) * flat];
}

function squared([x, y, z]: Vec, power: number): Vec {
  const n = (Math.abs(x) ** power + Math.abs(y) ** power + Math.abs(z) ** power) ** (1 / power);
  return [x / n, y / n, z / n];
}

function leafage(m: Sculptor, blobs: readonly Blob[], foliage: Foliage, rnd: Random, thin: number): void {
  const { shades, size, density, sway, square } = foliage;
  const tops = blobs.map(({ center, radius }) => center[1] + radius[1]);
  const top = Math.max(...tops);
  const bottom = Math.min(...blobs.map(({ center, radius }) => center[1] - radius[1]));
  for (const { center, radius } of blobs) {
    const wobble = rnd() * 6;
    const bump = (n: Vec) => 0.84 + 0.07 * Math.sin(n[0] * 5 + wobble) * Math.cos(n[2] * 5 + wobble) + 0.04 * Math.sin(n[1] * 7 + wobble);
    const core = (up: number) => blend(shades[0], shades[1], 0.35 + up * 0.75);
    if (square) m.dome(center, radius, 6, 12, core, (n) => bump(n) * (squared(n, square)[1] / (n[1] || 1e-3)), -1, 0.05);
    else m.dome(center, radius, 6, 10, core, bump, -1, sway * 0.4);
    const area = (radius[0] * radius[1] + radius[1] * radius[2] + radius[0] * radius[2]) / 3;
    const count = Math.round((density * area * thin * thin) / (size * size));
    const turn = rnd() * 6.283;
    for (let i = 0; i < count; i += 1) {
      const ball = around(i, count, turn);
      if (ball[1] < -0.82) continue;
      const n = square ? squared(ball, square) : ball;
      const deep = rnd();
      const reach = mix(0.8, 1.13, deep);
      const root: Vec = [center[0] + n[0] * radius[0] * reach, center[1] + n[1] * radius[1] * reach, center[2] + n[2] * radius[2] * reach];
      const buried = blobs.some((b) => b.center !== center && Math.hypot((root[0] - b.center[0]) / b.radius[0], (root[1] - b.center[1]) / b.radius[1], (root[2] - b.center[2]) / b.radius[2]) < 0.82);
      if (buried) continue;
      const jitter: Vec = [rnd() - 0.5, rnd() - 0.5, rnd() - 0.5];
      const facing = unit(along(ball, jitter, 1.1));
      const hang = unit(along(cross(facing, unit([jitter[2], 0.4, jitter[0]])), [0, -1, 0], 0.35));
      const normal = unit([ball[0], ball[1] + 0.35, ball[2]]);
      const height = (root[1] - bottom) / (top - bottom);
      const light = Math.max(0, Math.min(1, 0.3 + 0.46 * height + 0.3 * ball[1] + (deep - 0.5) * 0.34 + (rnd() - 0.5) * 0.22));
      const tone = light < 0.5 ? blend(shades[0], shades[1], light * 2) : blend(shades[1], shades[2], light * 2 - 1);
      const length = (size * mix(0.8, 1.3, rnd())) / thin;
      m.leaf(along(root, hang, -length * 0.5), hang, facing, length, length * 0.62, normal, blend(tone, shades[0], 0.22), tone, sway * mix(0.6, 1, height));
    }
  }
}

function trunk(m: Sculptor, height: number, radius: number, lean: number, rnd: Random, color: (ring: number, side: number) => number = (ring, side) => blend(BARK, side % 2 ? 0x3f2e25 : 0x7d624d, 0.18 + ring * 0.06)): Vec {
  const turn = rnd() * 6.283;
  const path = [0, 0.05, 0.16, 0.45, 0.75, 1].map((t): Vec => [Math.cos(turn) * lean * t * t, height * t - 0.06, Math.sin(turn) * lean * t * t]);
  m.tube(path, [2.1, 1.5, 1.12, 0.92, 0.8, 0.66].map((k) => k * radius), 9, color, () => 0, 0.3);
  return path[5]!;
}

function branch(m: Sculptor, from: Vec, to: Vec, radius: number): void {
  const middle: Vec = [mix(from[0], to[0], 0.55), mix(from[1], to[1], 0.38), mix(from[2], to[2], 0.55)];
  m.tube([from, middle, to], [radius, radius * 0.66, radius * 0.24], 6, (_, side) => blend(BARK, side % 2 ? 0x3f2e25 : 0x7d624d, 0.25));
}

interface TreeForm {
  readonly shades: Shades;
  readonly trunk: number;
  readonly girth: number;
  readonly spread: number;
  readonly rise: number;
  readonly blobs: number;
  readonly size: number;
  readonly leaf: number;
}

function broadleaf(form: TreeForm, seed: number, thin: number): Sculptor {
  const m = new Sculptor();
  const rnd = seeded(seed);
  const crown = trunk(m, form.trunk, form.girth, 0.22, rnd);
  const blobs: Blob[] = [{ center: [crown[0], form.trunk + form.rise * 0.62, crown[2]], radius: [form.size, form.size * 0.84, form.size] }];
  const total = form.blobs + 4;
  for (let i = 0; i < total; i += 1) {
    const isUpper = i >= form.blobs;
    const a = (i / (isUpper ? 4 : form.blobs)) * Math.PI * 2 + rnd() * 0.7;
    const r = form.spread * (isUpper ? 0.5 : mix(0.72, 1, rnd()));
    const size = form.size * mix(0.5, 0.8, rnd());
    const center: Vec = [crown[0] + Math.cos(a) * r, form.trunk + form.rise * (isUpper ? mix(0.72, 0.98, rnd()) : mix(0.1, 0.5, rnd())), crown[2] + Math.sin(a) * r];
    blobs.push({ center, radius: [size, size * mix(0.66, 0.84, rnd()), size] });
    if (isUpper) continue;
    branch(m, along(crown, [0, -1, 0], form.trunk * mix(0.05, 0.3, rnd())), along(center, [0, -1, 0], size * 0.3), form.girth * 0.5);
  }
  leafage(m, blobs, { shades: form.shades, size: form.leaf * 0.7, density: 19, sway: 0.7 }, rnd, thin);
  return m;
}

function birch(shades: Shades, seed: number, thin: number): Sculptor {
  const m = new Sculptor();
  const rnd = seeded(seed);
  const bark = Array.from({ length: 80 }, () => rnd());
  const top = trunk(m, 3.4, 0.105, 0.2, rnd, (ring, side) => (bark[ring * 9 + side]! < 0.24 ? 0x4b4a48 : 0xe4dfd4));
  const blobs = Array.from({ length: 7 }, (_, i): Blob => {
    const t = i / 6;
    const a = i * GOLDEN;
    const r = 0.52 * Math.sin(Math.PI * (0.16 + 0.8 * t));
    const size = mix(0.72, 0.46, t);
    return { center: [top[0] * 0.8 + Math.cos(a) * r, 1.75 + t * 2.7, top[2] * 0.8 + Math.sin(a) * r], radius: [size, size * 0.86, size] };
  });
  leafage(m, blobs, { shades, size: 0.21, density: 9.5, sway: 0.9 }, rnd, thin);
  return m;
}

function poplar(seed: number, thin: number): Sculptor {
  const m = new Sculptor();
  const rnd = seeded(seed);
  trunk(m, 1.4, 0.13, 0, rnd);
  const blobs = Array.from({ length: 6 }, (_, i): Blob => {
    const t = i / 5;
    const size = 0.86 * Math.sin(Math.PI * (0.24 + 0.66 * t));
    return { center: [(rnd() - 0.5) * 0.16, 1.25 + t * 3.9, (rnd() - 0.5) * 0.16], radius: [size, size * 1.25, size] };
  });
  leafage(m, blobs, { shades: GREENS.moss, size: 0.23, density: 10, sway: 0.7 }, rnd, thin);
  return m;
}

function pine(height: number, reach: number, seed: number, thin: number): Sculptor {
  const m = new Sculptor();
  const rnd = seeded(seed);
  const shades = GREENS.pine;
  trunk(m, height * 0.9, height * 0.03, 0, rnd);
  const tiers = Math.round(height * 2.5 * thin);
  for (let tier = 0; tier < tiers; tier += 1) {
    const t = tier / (tiers - 1);
    const y = mix(height * 0.16, height * 0.97, t ** 0.92);
    const r = reach * (1 - t) ** 0.86 + 0.08;
    const boughs = Math.max(4, Math.round(mix(15, 5, t) * thin));
    for (let i = 0; i < boughs; i += 1) {
      const a = ((i + (tier % 2) * 0.5) / boughs) * Math.PI * 2 + (rnd() - 0.5) * 0.3;
      const length = r * mix(0.82, 1.1, rnd());
      const out: Vec = [Math.cos(a), -0.34, Math.sin(a)];
      const across: Vec = [-Math.sin(a), 0, Math.cos(a)];
      const root: Vec = [0, y, 0];
      const width = (Math.max(0.2, (r * 4.6) / boughs) * mix(0.8, 1.15, rnd())) / Math.sqrt(thin);
      const tip = along(root, out, length);
      const middle = along(along(root, out, length * 0.62), [0, 1, 0], length * 0.07);
      const light = 0.3 + 0.5 * t + (rnd() - 0.5) * 0.4;
      const edge = blend(shades[1], shades[2], light);
      const normal = unit([Math.cos(a) * 0.75, 0.85, Math.sin(a) * 0.75]);
      const ids = [
        m.vertex(root, normal, shades[0], 0.1),
        m.vertex(along(along(middle, across, width / 2), [0, -1, 0], width * 0.22), normal, blend(shades[0], edge, 0.7), 0.35),
        m.vertex(tip, normal, edge, 0.5),
        m.vertex(along(along(middle, across, -width / 2), [0, -1, 0], width * 0.22), normal, blend(shades[0], edge, 0.7), 0.35),
        m.vertex(middle, normal, blend(shades[1], edge, 0.5), 0.3),
      ] as const;
      m.triangle(ids[0], ids[4], ids[1]);
      m.triangle(ids[1], ids[4], ids[2]);
      m.triangle(ids[2], ids[4], ids[3]);
      m.triangle(ids[3], ids[4], ids[0]);
    }
  }
  return m;
}

function willow(seed: number, thin: number): Sculptor {
  const m = new Sculptor();
  const rnd = seeded(seed);
  const shades = GREENS.willow;
  const top = trunk(m, 2.3, 0.24, 0.3, rnd);
  const crown: Blob[] = [{ center: [top[0], 3.75, top[2]], radius: [1.15, 0.8, 1.15] }];
  const limbs = 6;
  for (let i = 0; i < limbs; i += 1) {
    const a = (i / limbs) * Math.PI * 2 + rnd() * 0.5;
    const center: Vec = [top[0] + Math.cos(a) * 1.05, 3.4 + rnd() * 0.3, top[2] + Math.sin(a) * 1.05];
    crown.push({ center, radius: [0.8, 0.55, 0.8] });
    branch(m, along(top, [0, -1, 0], mix(0.1, 0.5, rnd())), center, 0.1);
  }
  leafage(m, crown, { shades, size: 0.2, density: 10, sway: 0.4 }, rnd, thin);
  const tresses = Math.round(46 * thin);
  for (let i = 0; i < tresses; i += 1) {
    const a = i * GOLDEN;
    const ring = Math.sqrt(mix(0.3, 1, (i + 0.5) / tresses));
    const from: Vec = [top[0] + Math.cos(a) * ring * 1.45, 3.95 - ring * ring * 0.62, top[2] + Math.sin(a) * ring * 1.45];
    const arch = mix(0.45, 0.8, rnd()) * ring;
    const drop = from[1] - mix(0.55, 1.35, rnd());
    const stems = 3;
    for (let stem = 0; stem < stems; stem += 1) {
      const b = a + (stem - 1) * 0.13 + (rnd() - 0.5) * 0.08;
      const reach = arch * mix(0.86, 1.1, rnd());
      const length = drop * mix(0.76, 1, rnd());
      const at = (t: number): Vec => [
        from[0] + Math.cos(b) * reach * (1 - (1 - t) ** 3),
        from[1] + 0.12 * Math.sin(Math.min(1, t * 3) * Math.PI) - length * t ** 1.35,
        from[2] + Math.sin(b) * reach * (1 - (1 - t) ** 3),
      ];
      const pairs = Math.round(length * 7.5 * thin);
      for (let k = 0; k < pairs; k += 1) {
        const t = (k + rnd() * 0.5) / pairs;
        const root = at(t);
        const ahead = at(Math.min(1, t + 0.04));
        const down = unit([ahead[0] - root[0], ahead[1] - root[1] - 0.02, ahead[2] - root[2]]);
        const outward: Vec = [Math.cos(b), 0, Math.sin(b)];
        const across: Vec = [-Math.sin(b), 0, Math.cos(b)];
        const side = k % 2 ? 1 : -1;
        const hang = unit(along(down, across, side * mix(0.2, 0.42, rnd())));
        const facing = unit(along(outward, across, (rnd() - 0.5) * 0.9));
        const light = 0.34 + 0.34 * ring + 0.22 * t + (rnd() - 0.5) * 0.24;
        const tone = light < 0.5 ? blend(shades[0], shades[1], light * 2) : blend(shades[1], shades[2], light * 2 - 1);
        const size = (mix(0.26, 0.34, rnd()) * mix(1, 0.72, t)) / thin;
        m.leaf(root, hang, facing, size, size * 0.3, unit([outward[0], 0.45, outward[2]]), blend(tone, shades[0], 0.3), tone, 0.12 + 0.75 * t);
      }
    }
  }
  return m;
}

function bush(seed: number, shades: Shades, thin: number, flower?: number): Sculptor {
  const m = new Sculptor();
  const rnd = seeded(seed);
  const blobs: Blob[] = [{ center: [0, 0.4, 0], radius: [0.52, 0.46, 0.5] }];
  for (let i = 0; i < 5; i += 1) {
    const a = i * 1.257 + rnd() * 0.5;
    const size = mix(0.28, 0.4, rnd());
    blobs.push({ center: [Math.cos(a) * 0.46, size * 0.74, Math.sin(a) * 0.46], radius: [size, size * 0.86, size] });
  }
  leafage(m, blobs, { shades, size: 0.13, density: 11.5, sway: 0.4 }, rnd, thin);
  if (flower === undefined) return m;
  for (let i = 0; i < 34; i += 1) {
    const { center, radius } = blobs[i % blobs.length]!;
    const n = unit([rnd() - 0.5, rnd() * 0.7 + 0.12, rnd() - 0.5]);
    const p: Vec = [center[0] + n[0] * radius[0] * 1.08, center[1] + n[1] * radius[1] * 1.08, center[2] + n[2] * radius[2] * 1.08];
    blossom(m, p, n, 0.052, flower, 0.4);
  }
  return m;
}

function blossom(m: Sculptor, center: Vec, up: Vec, size: number, color: number, sway: number): void {
  const right = unit(cross(up, [0.3, 0.2, 1]));
  const front = cross(right, up);
  const heart = m.vertex(along(center, up, size * 0.1), up, 0xe9c46a, sway);
  const ring = Array.from({ length: 10 }, (_, i) => {
    const a = (i / 10) * Math.PI * 2;
    const r = size * (i % 2 ? 0.62 : 1);
    const p: Vec = [center[0] + (right[0] * Math.cos(a) + front[0] * Math.sin(a)) * r, center[1] + (right[1] * Math.cos(a) + front[1] * Math.sin(a)) * r + size * 0.24, center[2] + (right[2] * Math.cos(a) + front[2] * Math.sin(a)) * r];
    return m.vertex(p, up, i % 2 ? blend(color, 0x6b3a44, 0.14) : color, sway);
  });
  for (let i = 0; i < 10; i += 1) m.triangle(heart, ring[i]!, ring[(i + 1) % 10]!);
}

function hedge(thin: number): Sculptor {
  const m = new Sculptor();
  leafage(m, [{ center: [0, 0.4, 0], radius: [0.84, 0.42, 0.36] }], { shades: GREENS.moss, size: 0.115, density: 11.5, sway: 0.12, square: 5 }, seeded(63), thin);
  return m;
}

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

function topiary(thin: number): Sculptor {
  const m = new Sculptor();
  m.tube([[0, 0, 0], [0, 0.03, 0], [0, 0.42, 0], [0, 0.44, 0], [0, 0.5, 0]], [0.21, 0.23, 0.3, 0.33, 0.33], 14, () => 0xb9ae9c);
  m.tube([[0, 0.45, 0], [0, 0.451, 0]], [0.32, 0.01], 14, () => 0x4a3a2e);
  m.tube([[0, 0.44, 0], [0, 1, 0]], [0.035, 0.03], 6, () => BARK);
  leafage(m, [{ center: [0, 1.22, 0], radius: [0.4, 0.4, 0.4] }], { shades: GREENS.moss, size: 0.11, density: 11.5, sway: 0.15 }, seeded(9), thin);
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

const FORMS: Record<string, TreeForm> = {
  grand_oak: { shades: GREENS.oak, trunk: 2.5, girth: 0.34, spread: 2, rise: 2.6, blobs: 7, size: 1.55, leaf: 0.3 },
  oak_a: { shades: GREENS.oak, trunk: 1.6, girth: 0.17, spread: 0.95, rise: 1.7, blobs: 5, size: 0.98, leaf: 0.25 },
  oak_b: { shades: GREENS.olive, trunk: 1.5, girth: 0.16, spread: 0.86, rise: 1.9, blobs: 5, size: 0.9, leaf: 0.24 },
  maple: { shades: GREENS.amber, trunk: 1.5, girth: 0.16, spread: 0.92, rise: 1.7, blobs: 5, size: 0.96, leaf: 0.25 },
  cherry: { shades: GREENS.blossom, trunk: 1.35, girth: 0.14, spread: 1.05, rise: 1.2, blobs: 6, size: 0.74, leaf: 0.19 },
};

const TREES: Record<string, (thin: number) => Sculptor> = {
  ...Object.fromEntries(Object.entries(FORMS).map(([name, form], i) => [name, (thin: number) => broadleaf(form, 101 + i * 37, thin)])),
  birch: (thin) => birch(GREENS.olive, 7, thin),
  birch_gold: (thin) => birch(GREENS.gold, 19, thin),
  poplar: (thin) => poplar(5, thin),
  pine_a: (thin) => pine(5.2, 1.6, 3, thin),
  pine_b: (thin) => pine(3.7, 1.3, 8, thin),
  willow: (thin) => willow(23, thin),
};

const PLANTS: Record<string, () => Sculptor> = {
  bush_a: () => bush(11, GREENS.oak, 1),
  bush_b: () => bush(17, GREENS.moss, 1, 0xf1d3d2),
  hedge: () => hedge(1),
  tulips_a: () => tulips([0xb9503f, 0xd98a4a, 0xe9c46a], 3),
  tulips_b: () => tulips([0xe9d9dc, 0xc78fa0, 0xa796cf], 5),
  lavender,
  fern,
  reeds,
  lily,
  rocks_a: () => rocks(4, 3),
  rocks_b: () => rocks(9, 1),
  mushrooms,
  topiary: () => topiary(1),
  log_seat: logSeat,
};

const SHADOWS: Record<string, () => Sculptor> = {
  bush_a: () => bush(11, GREENS.moss, 0.4),
  bush_b: () => bush(17, GREENS.moss, 0.4),
  hedge: () => hedge(0.4),
  topiary: () => topiary(0.4),
};

export const FLORA_RECIPES: Readonly<Record<string, () => PackedGeometry>> = Object.fromEntries([
  ...Object.entries(TREES).flatMap(([name, grow]) => [
    [name, () => grow(1).build()],
    [`${name}#far`, () => grow(0.5).build()],
    [`${name}#shadow`, () => grow(0.42).build()],
  ]),
  ...Object.entries(PLANTS).map(([name, grow]) => [name, () => grow().build()]),
  ...Object.entries(SHADOWS).map(([name, grow]) => [`${name}#shadow`, () => grow().build()]),
]);
