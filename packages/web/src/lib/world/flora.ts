import { CLIMBER_RECIPES } from "./climbers.ts";
import type { PackedGeometry } from "./kitFormat.ts";
import { PERENNIAL_RECIPES } from "./perennials.ts";
import { PONDSIDE_RECIPES } from "./pondside.ts";
import { seeded } from "./random.ts";
import { blend, mix, Sculptor, type Vec } from "./sculptor.ts";
import { SHRUB_RECIPES } from "./shrubs.ts";
import { STONE_RECIPES } from "./stones.ts";
import { growTree, streetTree, TREE_FORMS, type TreeForm, treePit } from "./trees.ts";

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
  ...STONE_RECIPES,
} satisfies Readonly<Record<string, () => { build(): PackedGeometry }>>;
export type PlantName = keyof typeof PLANTS;

export const FLORA_RECIPES = mapValues(PLANTS, (grow: () => { build(): PackedGeometry }) => () => grow().build());
