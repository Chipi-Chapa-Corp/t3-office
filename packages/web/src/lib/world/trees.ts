import { clothe, drape, shed, type Foliage, type Fringe, GREENS, type Mass, type Random } from "./foliage.ts";
import type { Bark } from "./kitFormat.ts";
import { Plant } from "./plant.ts";
import { seeded } from "./random.ts";
import { along, blend, mix, Sculptor, type Vec } from "./sculptor.ts";

interface Tier {
  readonly y: number;
  readonly reach: number;
  readonly count: number;
  readonly size: number;
  readonly flat: number;
}

export interface TreeForm {
  readonly seed: number;
  readonly foliage: Foliage;
  readonly bark: { readonly skin: Bark; readonly low: number; readonly high: number };
  readonly girth: number;
  readonly fork: number;
  readonly top: number;
  readonly lean: number;
  readonly crook: number;
  readonly limbs: number;
  readonly slope: number;
  readonly tiers: readonly Tier[];
  readonly fringe?: Fringe;
  readonly petals?: number;
  readonly roots?: number;
}

function pathAt(path: readonly Vec[], t: number): Vec {
  const spot = Math.min(0.9999, t) * (path.length - 1);
  const i = Math.floor(spot);
  const [a, b] = [path[i]!, path[i + 1]!];
  return [mix(a[0], b[0], spot - i), mix(a[1], b[1], spot - i), mix(a[2], b[2], spot - i)];
}

function curve(from: Vec, knee: Vec, to: Vec, steps: number): Vec[] {
  return Array.from({ length: steps + 1 }, (_, i): Vec => {
    const t = i / steps;
    const [a, b, c] = [(1 - t) * (1 - t), 2 * t * (1 - t), t * t];
    return [from[0] * a + knee[0] * b + to[0] * c, from[1] * a + knee[1] * b + to[1] * c, from[2] * a + knee[2] * b + to[2] * c];
  });
}

function flat([x, , z]: Vec): number {
  return Math.hypot(x, z);
}

function raiseMasses(tiers: readonly Tier[], stem: (y: number) => Vec, rnd: Random): Mass[] {
  return tiers.flatMap(({ y, reach, count, size, flat: squash }, level) => {
    const turn = level * 1.1 + rnd() * 0.8;
    return Array.from({ length: count }, (_, i): Mass => {
      const a = turn + (i / count) * Math.PI * 2 + ((rnd() - 0.5) * 2.4) / count;
      const out = reach * mix(0.78, 1.12, rnd());
      const height = y + (rnd() - 0.5) * size;
      const [x, , z] = stem(height);
      const r = size * mix(0.78, 1.18, rnd());
      return { center: [x + Math.cos(a) * out, height, z + Math.sin(a) * out], radius: [r, r * squash, r * mix(0.86, 1.1, rnd())] };
    });
  });
}

export function growTree(form: TreeForm): Plant {
  const { girth, fork, top, lean, crook, bark, foliage, tiers, slope } = form;
  const plant = new Plant();
  const rnd = seeded(form.seed);
  const turn = rnd() * 6.283;
  const phase = rnd() * 6.283;
  const stem = (y: number): Vec => {
    const t = Math.max(0, y) / top;
    const sway = crook * Math.sin(t * 5.2 + phase) * Math.min(1, t * 3);
    return [Math.cos(turn) * lean * t * t + Math.sin(turn) * sway, y, Math.sin(turn) * lean * t * t - Math.cos(turn) * sway];
  };
  const thickness = (y: number) => girth * (0.2 + 0.8 * Math.max(0, 1 - Math.max(0, y) / top) ** 0.75) + girth * 0.95 * Math.exp((-Math.max(0, y) / girth) * 1.5);
  const barkAt = (y: number, side: number) => blend(blend(bark.low, bark.high, (y / top) * 1.5), 0x2a2420, (side % 3) * 0.05);

  plant.wear(bark.skin);
  const heights = [-0.06, girth * 0.3, girth * 1.1, girth * 2.6, ...[0.3, 0.5, 0.68, 0.84, 1].map((t) => mix(girth * 2.6, top, t))];
  plant.core.tube(heights.map(stem), heights.map(thickness), 9, (ring, side) => barkAt(heights[ring]!, side), (ring) => 0.12 * (heights[ring]! / top) ** 2);
  const roots = form.roots ?? 5;
  for (let i = 0; i < roots; i += 1) {
    const a = phase + (i / roots) * Math.PI * 2 + (rnd() - 0.5) * 0.5;
    const reach = girth * mix(2.6, 3.6, rnd());
    const spot = (r: number, y: number, bend = 0): Vec => [Math.cos(a + bend) * r, y, Math.sin(a + bend) * r];
    plant.twigs.tube([spot(girth * 0.7, girth * 0.95), spot(girth * 1.7, girth * 0.1), spot(reach, -girth * 0.22, 0.2)], [girth * 0.42, girth * 0.27, girth * 0.12], 5, (_, side) => barkAt(0, side));
  }

  plant.wear(bark.skin, true);
  const masses = raiseMasses(tiers, stem, rnd);
  const outer = masses.filter(({ center }) => flat(along(center, stem(center[1]), -1)) > girth * 2);
  const groups = Array.from({ length: Math.min(form.limbs, outer.length) }, (): Mass[] => []);
  [...outer]
    .sort((p, q) => Math.atan2(p.center[2], p.center[0]) - Math.atan2(q.center[2], q.center[0]))
    .forEach((mass, i) => groups[Math.floor((i / outer.length) * groups.length)]!.push(mass));
  for (const group of groups) {
    const goal: Vec = [0, 1, 2].map((axis) => group.reduce((sum, { center }) => sum + center[axis]!, 0) / group.length) as [number, number, number];
    const base = stem(Math.max(fork * mix(0.92, 1.12, rnd()), Math.min(top * 0.9, goal[1] - flat(along(goal, stem(goal[1]), -1)) * slope)));
    const knee: Vec = [mix(base[0], goal[0], 0.5), mix(base[1], goal[1], slope > 0.6 ? 0.62 : 0.34), mix(base[2], goal[2], 0.5)];
    const tip = group.length === 1 ? goal : along(goal, [0, 1, 0], -group[0]!.radius[1] * 0.4);
    const twist = (): Vec => [(rnd() - 0.5) * crook, (rnd() - 0.5) * crook * 0.6, (rnd() - 0.5) * crook];
    const limb = curve(base, along(knee, twist(), 2), tip, 6);
    const thick = Math.min(thickness(base[1]) * 0.72, girth * (group.length === 1 ? 0.34 : 0.56));
    plant.core.tube(limb, [1.15, 0.88, 0.76, 0.64, 0.52, 0.4, 0.26].map((k) => k * thick), 6, (ring, side) => barkAt(limb[ring]![1], side), (ring) => 0.05 + ring * 0.04);
    for (const { center, radius } of group) {
      const from = pathAt(limb, mix(0.45, 0.8, rnd()));
      const heart = along(center, [0, 1, 0], -radius[1] * 0.25);
      if (group.length > 1) {
        const middle = along([mix(from[0], heart[0], 0.5), mix(from[1], heart[1], 0.36), mix(from[2], heart[2], 0.5)], twist(), 0.7);
        plant.twigs.tube(curve(from, middle, heart, 4), [0.5, 0.38, 0.3, 0.22, 0.14].map((k) => k * thick), 5, (_, side) => barkAt(center[1], side), (ring) => 0.18 + ring * 0.06);
      }
      for (let i = 0; i < 3; i += 1) {
        const a = rnd() * 6.283;
        const end: Vec = [center[0] + Math.cos(a) * radius[0] * 0.8, center[1] + radius[1] * mix(-0.1, 0.6, rnd()), center[2] + Math.sin(a) * radius[2] * 0.8];
        plant.trim.tube([heart, end], [thick * 0.15, thick * 0.05], 3, (_, side) => barkAt(center[1], side), (ring) => 0.42 + ring * 0.2);
      }
    }
  }
  clothe(plant, masses, foliage, rnd);
  if (form.fringe) drape(plant, masses, foliage.shades, form.fringe, rnd);
  if (form.petals) shed(plant, masses, foliage.shades, form.petals, rnd);
  return plant;
}

const OAK_BARK = { skin: "furrowed", low: 0x5d4d40, high: 0x7d6a56 } as const;
const GREY_BARK = { skin: "smooth", low: 0x625a50, high: 0x847a6c } as const;
const BIRCH_BARK = { skin: "birch", low: 0xe6e1d8, high: 0xefe9e0 } as const;
const CHERRY_BARK = { skin: "banded", low: 0x4d3530, high: 0x70493f } as const;
const PLANE_BARK = { skin: "plane", low: 0xa9a083, high: 0xc3bb99 } as const;
const PINE_BARK = { skin: "pine", low: 0x5d463b, high: 0xc07848 } as const;

const birch = (foliage: Foliage, seed: number): TreeForm => ({
  seed, foliage, bark: BIRCH_BARK, girth: 0.085, fork: 1.2, top: 4.5, lean: 0.24, crook: 0.07, limbs: 13, slope: 1.35, roots: 3,
  tiers: [
    { y: 2.05, reach: 0.62, count: 3, size: 0.42, flat: 0.8 },
    { y: 2.75, reach: 0.66, count: 4, size: 0.46, flat: 0.82 },
    { y: 3.45, reach: 0.46, count: 3, size: 0.44, flat: 0.9 },
    { y: 4.1, reach: 0.24, count: 2, size: 0.38, flat: 1 },
    { y: 4.62, reach: 0, count: 1, size: 0.3, flat: 1.15 },
  ],
  fringe: { size: 0.22, drop: [0.3, 0.75], columns: 6, floor: 1.15 },
});

export const TREE_FORMS = {
  grand_oak: {
    seed: 101, bark: OAK_BARK, girth: 0.36, fork: 1.75, top: 5.2, lean: 0.35, crook: 0.3, limbs: 6, slope: 0.4, roots: 7,
    foliage: { shades: GREENS.oak, kind: "lobed", size: 0.32, cover: 2.22, flex: 0.7 },
    tiers: [
      { y: 3.1, reach: 2.5, count: 7, size: 0.98, flat: 0.62 },
      { y: 4.4, reach: 2.05, count: 6, size: 1.08, flat: 0.68 },
      { y: 5.6, reach: 1.1, count: 4, size: 1.06, flat: 0.7 },
      { y: 6.35, reach: 0, count: 1, size: 0.95, flat: 0.72 },
    ],
  },
  oak_a: {
    seed: 138, bark: OAK_BARK, girth: 0.18, fork: 1.3, top: 3.3, lean: 0.2, crook: 0.18, limbs: 5, slope: 0.5,
    foliage: { shades: GREENS.oak, kind: "lobed", size: 0.24, cover: 2, flex: 0.7 },
    tiers: [
      { y: 2.05, reach: 1.35, count: 6, size: 0.54, flat: 0.66 },
      { y: 2.6, reach: 1.1, count: 6, size: 0.6, flat: 0.7 },
      { y: 3.25, reach: 0.85, count: 5, size: 0.62, flat: 0.72 },
      { y: 3.85, reach: 0.26, count: 2, size: 0.6, flat: 0.8 },
    ],
  },
  oak_b: {
    seed: 175, bark: OAK_BARK, girth: 0.17, fork: 1.35, top: 3.5, lean: 0.28, crook: 0.2, limbs: 5, slope: 0.75,
    foliage: { shades: GREENS.olive, kind: "lobed", size: 0.24, cover: 2, flex: 0.7 },
    tiers: [
      { y: 2.25, reach: 0.95, count: 5, size: 0.58, flat: 0.72 },
      { y: 3.1, reach: 0.85, count: 5, size: 0.6, flat: 0.8 },
      { y: 3.95, reach: 0.34, count: 2, size: 0.58, flat: 0.9 },
    ],
  },
  maple: {
    seed: 212, bark: GREY_BARK, girth: 0.16, fork: 1.35, top: 3.4, lean: 0.12, crook: 0.1, limbs: 5, slope: 0.95,
    foliage: { shades: GREENS.linden, kind: "star", size: 0.24, cover: 1.92, flex: 0.7 },
    tiers: [
      { y: 1.95, reach: 0.8, count: 5, size: 0.54, flat: 0.76 },
      { y: 2.5, reach: 1.08, count: 7, size: 0.55, flat: 0.8 },
      { y: 3.15, reach: 0.86, count: 5, size: 0.6, flat: 0.84 },
      { y: 3.8, reach: 0.36, count: 3, size: 0.56, flat: 0.86 },
    ],
  },
  linden: {
    seed: 64, bark: GREY_BARK, girth: 0.17, fork: 1.5, top: 4.3, lean: 0.06, crook: 0.06, limbs: 7, slope: 1.1,
    foliage: { shades: GREENS.linden, kind: "oval", size: 0.23, cover: 1.92, flex: 0.65 },
    tiers: [
      { y: 1.85, reach: 0.78, count: 5, size: 0.56, flat: 0.8 },
      { y: 2.45, reach: 1.02, count: 7, size: 0.56, flat: 0.86 },
      { y: 3.15, reach: 0.88, count: 6, size: 0.58, flat: 0.9 },
      { y: 3.85, reach: 0.52, count: 4, size: 0.56, flat: 0.95 },
      { y: 4.55, reach: 0.14, count: 2, size: 0.48, flat: 1.1 },
    ],
  },
  plane: {
    seed: 305, bark: PLANE_BARK, girth: 0.27, fork: 3.3, top: 6.3, lean: 0.25, crook: 0.2, limbs: 6, slope: 0.95, roots: 6,
    foliage: { shades: GREENS.plane, kind: "star", size: 0.32, cover: 2, flex: 0.75 },
    tiers: [
      { y: 4.7, reach: 1.75, count: 6, size: 0.82, flat: 0.68 },
      { y: 5.7, reach: 1.65, count: 6, size: 0.86, flat: 0.76 },
      { y: 6.8, reach: 0.75, count: 3, size: 0.86, flat: 0.78 },
      { y: 7.4, reach: 0, count: 1, size: 0.7, flat: 0.85 },
    ],
  },
  robinia: {
    seed: 77, bark: OAK_BARK, girth: 0.16, fork: 1.6, top: 4.2, lean: 0.4, crook: 0.3, limbs: 5, slope: 0.85,
    foliage: { shades: GREENS.olive, kind: "feather", size: 0.3, cover: 1.55, flex: 0.95 },
    tiers: [
      { y: 2.6, reach: 1.15, count: 4, size: 0.56, flat: 0.55 },
      { y: 3.5, reach: 0.95, count: 4, size: 0.58, flat: 0.56 },
      { y: 4.4, reach: 0.5, count: 3, size: 0.55, flat: 0.6 },
    ],
  },
  cherry: {
    seed: 249, petals: 26, bark: CHERRY_BARK, girth: 0.15, fork: 0.95, top: 2.3, lean: 0.2, crook: 0.22, limbs: 5, slope: 0.7,
    foliage: { shades: GREENS.blossom, kind: "petal", size: 0.17, cover: 1.55, flex: 0.65 },
    tiers: [
      { y: 2.1, reach: 1.3, count: 7, size: 0.52, flat: 0.6 },
      { y: 2.75, reach: 0.8, count: 5, size: 0.56, flat: 0.66 },
      { y: 3.2, reach: 0.1, count: 1, size: 0.56, flat: 0.7 },
    ],
  },
  birch: birch({ shades: GREENS.linden, kind: "oval", size: 0.2, cover: 1.33, flex: 0.95 }, 7),
  birch_gold: birch({ shades: GREENS.gold, kind: "oval", size: 0.2, cover: 1.33, flex: 0.95 }, 19),
  poplar: {
    seed: 5, bark: GREY_BARK, girth: 0.13, fork: 0.5, top: 5.2, lean: 0.05, crook: 0.05, limbs: 9, slope: 2.6,
    foliage: { shades: GREENS.moss, kind: "oval", size: 0.23, cover: 1.41, flex: 0.8 },
    tiers: [
      { y: 1.0, reach: 0.24, count: 3, size: 0.34, flat: 1.5 },
      { y: 1.6, reach: 0.32, count: 4, size: 0.38, flat: 1.7 },
      { y: 2.3, reach: 0.32, count: 4, size: 0.4, flat: 1.75 },
      { y: 3.0, reach: 0.3, count: 4, size: 0.38, flat: 1.8 },
      { y: 3.7, reach: 0.24, count: 3, size: 0.36, flat: 1.8 },
      { y: 4.4, reach: 0.16, count: 2, size: 0.32, flat: 1.9 },
      { y: 5.05, reach: 0.04, count: 1, size: 0.27, flat: 2.4 },
    ],
  },
  pine_a: {
    seed: 3, bark: PINE_BARK, girth: 0.17, fork: 2.5, top: 4.9, lean: 0.45, crook: 0.2, limbs: 9, slope: 0.12, roots: 4,
    foliage: { shades: GREENS.pine, kind: "needle", size: 0.26, cover: 1.78, flex: 0.45 },
    tiers: [
      { y: 3.05, reach: 1.15, count: 3, size: 0.62, flat: 0.36 },
      { y: 3.85, reach: 0.95, count: 4, size: 0.68, flat: 0.38 },
      { y: 4.65, reach: 0.6, count: 3, size: 0.68, flat: 0.42 },
      { y: 5.2, reach: 0, count: 1, size: 0.72, flat: 0.45 },
    ],
  },
  pine_b: {
    seed: 8, bark: PINE_BARK, girth: 0.1, fork: 0.45, top: 3.4, lean: 0.1, crook: 0.06, limbs: 15, slope: -0.05, roots: 3,
    foliage: { shades: GREENS.pine, kind: "needle", size: 0.2, cover: 1.48, flex: 0.4 },
    tiers: [
      { y: 0.8, reach: 0.78, count: 5, size: 0.44, flat: 0.5 },
      { y: 1.5, reach: 0.62, count: 5, size: 0.42, flat: 0.52 },
      { y: 2.2, reach: 0.42, count: 4, size: 0.38, flat: 0.55 },
      { y: 2.85, reach: 0.2, count: 3, size: 0.3, flat: 0.7 },
      { y: 3.4, reach: 0, count: 1, size: 0.22, flat: 1.5 },
    ],
  },
  willow: {
    seed: 23, bark: OAK_BARK, girth: 0.25, fork: 1.35, top: 3, lean: 0.45, crook: 0.24, limbs: 6, slope: 1, roots: 6,
    foliage: { shades: GREENS.willow, kind: "oval", size: 0.2, cover: 0.96, flex: 0.6 },
    tiers: [
      { y: 3.05, reach: 1.45, count: 8, size: 0.66, flat: 0.66 },
      { y: 3.7, reach: 0.95, count: 5, size: 0.74, flat: 0.68 },
      { y: 4.2, reach: 0.1, count: 1, size: 0.8, flat: 0.62 },
    ],
    fringe: { size: 0.42, drop: [0.9, 2.9], columns: 12, floor: 0.7 },
  },
} as const satisfies Record<string, TreeForm>;

const IRON = 0x39424f;
const STAKE = 0xb08a5f;
const SOIL = 0x4a3a2e;

function layGrate(m: Sculptor): void {
  for (const side of [-1, 1]) {
    m.box(side * 0.56, 0, 0, 0.06, 0.03, 1.18, IRON);
    m.box(0, 0, side * 0.56, 1.06, 0.03, 0.06, IRON);
    for (const lane of [0.16, 0.26, 0.36, 0.46]) m.box(side * lane, 0, 0, 0.045, 0.022, 1.06, IRON);
  }
}

export function treePit(): Sculptor {
  const m = new Sculptor();
  m.box(0, 0, 0, 1.1, 0.012, 1.1, SOIL);
  layGrate(m);
  return m;
}

export function streetTree(): Plant {
  const plant = growTree({
    ...TREE_FORMS.linden, seed: 90, girth: 0.055, fork: 1.75, top: 3.2, crook: 0.03, limbs: 4, roots: 0,
    foliage: { ...TREE_FORMS.linden.foliage, size: 0.22 },
    tiers: [
      { y: 2.15, reach: 0.36, count: 4, size: 0.36, flat: 0.9 },
      { y: 2.75, reach: 0.32, count: 3, size: 0.36, flat: 0.95 },
      { y: 3.25, reach: 0, count: 1, size: 0.34, flat: 1.1 },
    ],
  });
  plant.wear(null);
  const m = plant.core;
  for (const side of [-1, 1]) {
    m.tube([[side * 0.3, -0.05, 0], [side * 0.29, 1.62, 0], [side * 0.29, 1.65, 0]], [0.032, 0.03, 0.012], 6, () => STAKE);
    m.tube([[side * 0.29, 1.48, 0], [side * 0.05, 1.5, 0.05]], [0.014, 0.014], 4, () => IRON);
  }
  layGrate(m);
  return plant;
}
