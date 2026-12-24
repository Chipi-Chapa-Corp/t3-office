import type { GroundGrid } from "./groundGrid.ts";
import type { ParkLayout, Spot } from "./parkLayout.ts";
import type { Quad } from "./plan.ts";

const VIEW_X = 0.636;
const VIEW_Z = 0.772;
const STREET_REACH = 46;
const TREE_STEP = 5.6;

export interface Species {
  readonly asset: string;
  readonly r: number;
  readonly height: number;
  readonly scale: number;
}

export const SPECIES = {
  oak: { asset: "oak_a", r: 1.9, height: 4.4, scale: 0.95 },
  olive: { asset: "oak_b", r: 1.8, height: 4.3, scale: 0.95 },
  maple: { asset: "maple", r: 1.9, height: 4.4, scale: 0.95 },
  cherry: { asset: "cherry", r: 1.9, height: 3.6, scale: 1 },
  birch: { asset: "birch", r: 1.2, height: 4.6, scale: 0.95 },
  pine: { asset: "pine_a", r: 1.6, height: 5.4, scale: 0.95 },
  poplar: { asset: "poplar", r: 0.9, height: 5.6, scale: 0.95 },
  willow: { asset: "willow", r: 2.3, height: 4.6, scale: 0.92 },
  veteran: { asset: "grand_oak", r: 3.6, height: 7.2, scale: 0.9 },
} as const satisfies Readonly<Record<string, Species>>;

export interface Plant {
  readonly asset: string;
  readonly step: number;
  readonly rows: 1 | 2;
  readonly count: number;
  readonly scale: number;
}

const plant = (asset: string, step: number, rows: 1 | 2, count: number, scale: number): Plant => ({ asset, step, rows, count, scale });
export const SUNNY_BED: readonly Plant[] = [
  plant("tulips_a", 0.68, 2, 7, 1.25),
  plant("bush_b", 1.5, 1, 1, 0.8),
  plant("lavender", 0.7, 1, 4, 1.3),
  plant("hedge", 1.5, 1, 2, 0.76),
  plant("tulips_b", 0.68, 2, 7, 1.25),
  plant("bush_a", 1.4, 1, 2, 0.72),
  plant("tulips_a", 0.68, 2, 5, 1.25),
  plant("lavender", 0.7, 1, 5, 1.25),
];
export const SHADY_BED: readonly Plant[] = [
  plant("hedge", 1.5, 1, 3, 0.76),
  plant("fern", 1.05, 2, 5, 0.85),
  plant("bush_a", 1.4, 1, 2, 0.75),
  plant("fern", 1.05, 2, 3, 0.95),
  plant("tulips_b", 0.68, 2, 5, 1.2),
];
export const PATH_DRIFTS: readonly Plant[] = [plant("lavender", 0.72, 1, 4, 1.3), plant("tulips_b", 0.68, 2, 6, 1.15), plant("lavender", 0.72, 1, 6, 1.2), plant("tulips_a", 0.68, 2, 7, 1.15)];

export interface Bloom {
  readonly asset: string;
  readonly at: number;
  readonly row: number;
  readonly scale: number;
}

export function* sowDrifts(length: number, drifts: readonly Plant[], first: number, gap: number): Generator<Bloom> {
  let along = 0;
  for (let i = first; ; i += 1) {
    const { asset, step, rows, count, scale } = drifts[i % drifts.length]!;
    for (let k = 0; k < count; k += 1, along += step) {
      if (along + step > length) return;
      for (let row = 0; row < rows; row += 1) yield { asset, at: along + step * (row === 0 ? 0.5 : 1), row, scale };
    }
    along += gap;
  }
}

export function hidesOffice(ground: GroundGrid, x: number, z: number, { height, r }: Species): boolean {
  for (let along = 1; along < height * 1.12; along += 0.8) {
    for (const side of [-0.7, 0, 0.7]) {
      if (ground.isIndoor(x - VIEW_X * along + VIEW_Z * side * r, z - VIEW_Z * along - VIEW_X * side * r)) return true;
    }
  }
  return false;
}

export interface Stand {
  readonly species: Species;
  readonly spots: readonly Spot[];
}

function row(from: number, to: number, spotAt: (along: number) => Spot): Spot[] {
  return Array.from({ length: Math.floor((to - from) / TREE_STEP) + 1 }, (_, i) => spotAt(from + i * TREE_STEP));
}

export function lineAvenues(garden: Quad, fence: number, { southWalk, westWalk }: ParkLayout): Stand[] {
  const [west, east] = [garden.x0 + 3, garden.x1 + STREET_REACH];
  return [
    { species: SPECIES.oak, spots: row(west, east, (x) => [x, garden.z1 - 0.95]) },
    { species: SPECIES.oak, spots: row(westWalk + 3.4, garden.x1 - 2, (x) => [x, southWalk - 2.7]) },
    { species: SPECIES.cherry, spots: row(west, east, (x) => [x, garden.z0 + 0.95]) },
    { species: SPECIES.poplar, spots: row(garden.z0 + 3, garden.z1 - 3, (z) => [fence - 2.4, z]) },
    { species: SPECIES.oak, spots: row(garden.z0 + 5, garden.z1 - 5, (z) => [garden.x0 + 1, z]) },
  ];
}

const TRIO: readonly Spot[] = [[0, 0], [2.3, 1.2], [0.5, 2.5]];
const COPSE: readonly Spot[] = [[0, 0], [2.1, -0.9], [-1.9, 0.9], [0.8, 2], [3.2, 1.3], [-1.1, -1.7], [1.4, -2.8]];

function group(species: Species, x: number, z: number, shape: readonly Spot[], spread = 1): Stand {
  return { species, spots: shape.map(([dx, dz]): Spot => [x + dx * spread, z + dz * spread]) };
}

export function plantGroves({ pond, lawn, glade, southBays, northBays, site, northWalk }: ParkLayout): Stand[] {
  const woods = [SPECIES.birch, SPECIES.pine, SPECIES.maple, SPECIES.olive];
  const middle = ({ x0, x1, z0, z1 }: Quad): Spot => [(x0 + x1) / 2, (z0 + z1) / 2];
  return [
    ...(pond ? [{ species: SPECIES.willow, spots: [[pond.x + 4.4, pond.z + 1.6] as const] }] : []),
    { species: SPECIES.veteran, spots: [[lawn.x0 + (lawn.x1 - lawn.x0) * 0.62, lawn.z1 - 3]] },
    group(SPECIES.birch, lawn.x1 - 2.6, lawn.z1 - 1.4, COPSE),
    group(SPECIES.pine, glade.x + 5.4, glade.z - 1, COPSE, 1.3),
    group(SPECIES.birch, glade.x - 5.6, glade.z + 2.4, COPSE, 1.05),
    group(SPECIES.maple, glade.x + 1.4, glade.z + 5, TRIO, 1.5),
    ...northBays.filter((bay) => Math.abs(middle(bay)[0] - glade.x) > 9).map((bay, i) => group(woods[i % woods.length]!, ...middle(bay), COPSE, 1.2)),
    ...southBays.map((bay, i) => group(woods[(i + 2) % woods.length]!, ...middle(bay), TRIO, 1.2)),
    group(SPECIES.pine, site.x0 + 4, (northWalk + site.z0) / 2, COPSE, 1.4),
    group(SPECIES.maple, site.x1 - 1, northWalk + 3, TRIO, 1.4),
  ];
}
