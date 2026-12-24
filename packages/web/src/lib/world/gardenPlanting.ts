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
  linden: { asset: "linden", r: 1.6, height: 5.2, scale: 0.95 },
  veteran: { asset: "grand_oak", r: 3.6, height: 7.2, scale: 0.9 },
} as const satisfies Readonly<Record<string, Species>>;

export interface Layer {
  readonly asset: string;
  readonly out: number;
  readonly step: number;
  readonly count: number;
  readonly scale: number;
}

const layer = (asset: string, out: number, step: number, count: number, scale: number): Layer => ({ asset, out, step, count, scale });
export type Bed = readonly (readonly Layer[])[];
export const BED_MODULE = 3.9;
export const SUNNY_BED: Bed = [
  [layer("hedge", 1.15, 1.5, 3, 0.8), layer("salvia", 1.75, 0.62, 5, 1.05), layer("moor_grass", 2.15, 1.3, 2, 0.8)],
  [layer("hydrangea", 1.15, 1.45, 2, 1.05), layer("tulips_b", 1.75, 0.66, 5, 1.3)],
  [layer("hedge", 1.15, 1.5, 3, 0.8), layer("echinacea", 1.75, 0.62, 4, 0.95), layer("sedum", 2.15, 0.62, 5, 1)],
  [layer("feather_reed", 1.05, 0.95, 3, 0.9), layer("yarrow", 1.7, 0.66, 4, 1)],
];
export const SHADY_BED: Bed = [
  [layer("hedge", 1.15, 1.5, 3, 0.8), layer("astilbe", 1.8, 0.85, 4, 1)],
  [layer("dogwood", 1.15, 1.5, 1, 0.9), layer("fern", 1.25, 1, 2, 1.1), layer("astilbe", 1.8, 0.7, 4, 1.05)],
];
export const TERRACE_BED: Bed = [[layer("lavender", 0.4, 0.8, 4, 1.35), layer("sedum", 0.95, 0.66, 5, 1)], [layer("hedge", 0.5, 1.5, 2, 0.72), layer("salvia", 1.05, 0.66, 5, 0.95)]];
export const POND_BED: Bed = [
  [layer("bush_b", 0.95, 1.5, 2, 0.9), layer("moor_grass", 0.4, 1, 3, 0.85)],
  [layer("fern", 0.75, 0.9, 2, 1.05), layer("astilbe", 0.35, 0.85, 3, 1)],
];
export const POND_BANK = [
  { asset: "sedum", reach: 1.32, step: 0.5 },
  { asset: "astilbe", reach: 1.56, step: 0.62 },
  { asset: "sedum", reach: 1.8, step: 0.6 },
] as const;
const CALM_LAWN: readonly Layer[] = [];
export const PATH_DRIFTS: Bed = [
  [layer("salvia", 0.95, 0.5, 7, 1.1), layer("sedum", 0.45, 0.55, 6, 1)],
  CALM_LAWN,
  [layer("feather_reed", 1.35, 0.9, 3, 0.85), layer("echinacea", 0.9, 0.52, 6, 0.95), layer("sedum", 0.45, 0.55, 6, 0.95)],
  CALM_LAWN,
  [layer("allium", 1.05, 0.62, 5, 0.95), layer("yarrow", 0.55, 0.55, 6, 0.95)],
  CALM_LAWN,
];
export const MEADOW_ISLANDS = [["feather_reed", "echinacea"], ["moor_grass", "salvia"], ["feather_reed", "yarrow"], ["moor_grass", "allium"]] as const;

export interface Bloom {
  readonly asset: string;
  readonly at: number;
  readonly out: number;
  readonly scale: number;
}

export function* plantBed(length: number, bed: Bed, first: number, module: number): Generator<Bloom> {
  const count = Math.max(1, Math.floor(length / module));
  const pitch = length / count;
  for (let i = 0; i < count; i += 1) {
    for (const { asset, out, step, count: plants, scale } of bed[(first + i) % bed.length]!) {
      const fit = Math.min(plants, Math.floor(pitch / step));
      for (let k = 0; k < fit; k += 1) yield { asset, at: (i + 0.5) * pitch + (k - (fit - 1) / 2) * step, out: out + (k % 2) * 0.12, scale };
    }
  }
}

export function hidesOffice(ground: GroundGrid, x: number, z: number, height: number, r: number): boolean {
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

export function lineAvenues(garden: Quad, fence: number, { southWalk, westWalk, forecourt }: ParkLayout): Stand[] {
  const [west, east] = [garden.x0 + 3, garden.x1 + STREET_REACH];
  const gateway = (from: number, away: 1 | -1) => [0.6, 5.2, 9.8].flatMap((along): Spot[] => [[garden.x0 + 2.4, from + away * along], [garden.x0 + 1, from + away * (along + 2.6)]]);
  return [
    { species: SPECIES.cherry, spots: [...gateway(forecourt.z0 - 1.4, -1), ...gateway(forecourt.z1 + 1.4, 1)] },
    { species: SPECIES.oak, spots: row(west, east, (x) => [x, garden.z1 - 0.95]) },
    { species: SPECIES.oak, spots: row(westWalk + 5.8, garden.x1 - 2, (x) => [x, southWalk - 2.7]) },
    { species: SPECIES.cherry, spots: row(west, east, (x) => [x, garden.z0 + 0.95]) },
    { species: SPECIES.poplar, spots: row(garden.z0 + 3, garden.z1 - 3, (z) => [fence - 2.4, z]) },
    { species: SPECIES.linden, spots: row(garden.z0 + 5, garden.z1 - 5, (z) => [garden.x0 + 1, z]) },
  ];
}

const TRIO: readonly Spot[] = [[0, 0], [2.3, 1.2], [0.5, 2.5]];
const COPSE: readonly Spot[] = [[0, 0], [2.1, -0.9], [-1.9, 0.9], [0.8, 2], [3.2, 1.3], [-1.1, -1.7], [1.4, -2.8]];
const ORCHARD: readonly Spot[] = [[0, 0], [4.6, 0.4], [-0.3, 4.6], [4.4, 5], [0.2, 9.3], [4.7, 9.6]];

function group(species: Species, x: number, z: number, shape: readonly Spot[], spread = 1): Stand {
  return { species, spots: shape.map(([dx, dz]): Spot => [x + dx * spread, z + dz * spread]) };
}

export function plantGroves({ pond, shore, lawn, glade, orchard, southBays, northBays, site, northWalk }: ParkLayout): Stand[] {
  const woods = [SPECIES.birch, SPECIES.pine, SPECIES.maple, SPECIES.olive];
  const middle = ({ x0, x1, z0, z1 }: Quad): Spot => [(x0 + x1) / 2, (z0 + z1) / 2];
  return [
    ...(pond && shore ? [{ species: SPECIES.willow, spots: [[pond.x + Math.sign(pond.x - shore.x) * 2.2, pond.z + 4.2] as const] }] : []),
    { species: SPECIES.veteran, spots: [[lawn.x0 + (lawn.x1 - lawn.x0) * 0.7, lawn.z1 - 2.6]] },
    group(SPECIES.birch, lawn.x1 - 2.4, (lawn.z0 + lawn.z1) / 2 - 1, TRIO, 1.1),
    group(SPECIES.pine, glade.x + 5.8, glade.z + 1, COPSE, 1.3),
    group(SPECIES.birch, glade.x - 6, glade.z + 2.4, COPSE, 1.05),
    group(SPECIES.maple, glade.x + 1.4, glade.z + 5.2, TRIO, 1.5),
    ...northBays.filter((bay) => Math.abs(middle(bay)[0] - glade.x) > 9).map((bay, i) => group(woods[i % woods.length]!, ...middle(bay), COPSE, 1.2)),
    ...southBays.map((bay, i) => group(woods[(i + 2) % woods.length]!, ...middle(bay), TRIO, 1.2)),
    group(SPECIES.pine, site.x0 + 4, (northWalk + site.z0) / 2 + 1, COPSE, 1.4),
    group(SPECIES.maple, site.x1 - 1, northWalk + 4, TRIO, 1.4),
    group(SPECIES.cherry, ...orchard, ORCHARD),
  ];
}
