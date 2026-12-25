import { CLIMBER_RECIPES } from "./climbers.ts";
import type { PackedGeometry } from "./kitFormat.ts";
import { PERENNIAL_RECIPES, salvia } from "./perennials.ts";
import { PONDSIDE_RECIPES } from "./pondside.ts";
import { seeded } from "./random.ts";
import { blend, mix, Sculptor, type Vec } from "./sculptor.ts";
import { SHRUB_RECIPES } from "./shrubs.ts";
import { growTree, streetTree, TREE_FORMS, type TreeForm, treePit } from "./trees.ts";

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

function mapValues<Name extends string, From, To>(record: Readonly<Record<Name, From>>, turn: (value: From) => To): Record<Name, To> {
  return Object.fromEntries(Object.entries<From>(record).map(([name, value]) => [name, turn(value)])) as Record<Name, To>;
}

const PLANTS = {
  ...mapValues(TREE_FORMS, (form: TreeForm) => () => growTree(form)),
  street_tree: streetTree,
  tree_pit: treePit,
  petal_drift: petalDrift,
  ...SHRUB_RECIPES,
  ...CLIMBER_RECIPES,
  ...PERENNIAL_RECIPES,
  ...PONDSIDE_RECIPES,
  rocks_a: () => rocks(4, 3),
  rocks_b: () => rocks(9, 1),
  log_seat: logSeat,
} satisfies Readonly<Record<string, () => { build(): PackedGeometry }>>;
export type PlantName = keyof typeof PLANTS;
const ACROSS_THE_ROOM = { salvia: () => salvia({ leaves: 16, width: 0.12, stalks: 8, whorls: 4, petals: 3, length: 0.11 }) } satisfies Partial<typeof PLANTS>;

export const FLORA_RECIPES = mapValues(PLANTS, (grow: () => { build(): PackedGeometry }) => () => grow().build());
export const ACROSS_RECIPES = mapValues(ACROSS_THE_ROOM, (grow: () => Sculptor) => () => grow().build());
