import { Carver } from "../../world/carver.ts";
import type { Placement } from "../../world/plan.ts";
import { blend } from "../../world/sculptor.ts";
import { LIT, OAK } from "../../world/shopJoinery.ts";
import { type Level, MALL } from "./mallPlan.ts";
import { troughsAt } from "./mallEdges.ts";

const CREAM = 0xf1e6d0;
const NAVY = 0x2b3a57;
const SOIL = 0x4a3728;

function planterBench(radius: number): Carver {
  const a = new Carver(3601, 0.25);
  a.lathe([[radius - 0.1, 0], [radius - 0.1, 0.08], [radius - 0.14, 0.1], [radius - 0.14, 0.39]], [0, 0, 0], CREAM, 28, { isOpen: true, smooth: 30 });
  a.lathe([[radius - 0.48, 0.4], [radius, 0.4], [radius + 0.02, 0.43], [radius, 0.46], [radius - 0.48, 0.46]], [0, 0, 0], OAK, 28, { isOpen: true, smooth: 30 });
  a.lathe([[radius - 0.46, 0.46], [radius - 0.48, 0.72], [radius - 0.54, 0.74], [radius - 0.58, 0.72], [radius - 0.58, 0.6], [0, 0.66]], [0, 0, 0], CREAM, 28, { isOpen: true, smooth: 30 });
  a.cylinder(radius - 0.6, 0.02, [0, 0, 0.66], SOIL, 0, 20);
  return a;
}

function island(): Carver {
  const a = new Carver(3602, 0.25);
  const [long, deep] = [3.6, 1.5];
  a.box([long - 0.2, deep - 0.2, 0.4], [0, 0, 0.2], CREAM, 0.03);
  for (let i = 0; i < 4; i += 1) for (const side of [-1, 1]) a.box([long, 0.1, 0.045], [0, side * (deep / 2 - 0.06 - i * 0.115), 0.43], blend(OAK, 0, a.random() * 0.1), 0.012);
  a.box([long - 0.5, deep - 0.96, 0.3], [0, 0, 0.55], CREAM, 0.02);
  a.box([long - 0.6, deep - 1.06, 0.02], [0, 0, 0.7], SOIL);
  return a;
}

function sofa(): Carver {
  const a = new Carver(3603, 0.25);
  const cloth = 0x5f8079;
  a.box([2.1, 0.86, 0.2], [0, 0, 0.27], cloth, 0.05);
  for (const x of [-0.5, 0.5]) a.box([0.98, 0.72, 0.17], [x, -0.05, 0.42], blend(cloth, 0xffffff, 0.08), 0.06);
  a.box([2.1, 0.2, 0.5], [0, 0.36, 0.56], cloth, 0.07);
  for (const x of [-1.02, 1.02]) a.box([0.16, 0.86, 0.36], [x, 0, 0.42], cloth, 0.06);
  for (const x of [-0.92, 0.92]) for (const y of [-0.32, 0.32]) a.cylinder(0.025, 0.18, [x, y, 0], OAK, 0, 6);
  a.box([0.42, 0.14, 0.4], [-0.72, 0.18, 0.66], 0xd9a04a, 0.06, { turn: [-0.25, 0, 0.1] });
  return a;
}

function table(): Carver {
  const a = new Carver(3604, 0.25);
  a.cylinder(0.42, 0.035, [0, 0, 0.71], OAK, 0.012, 20);
  a.cylinder(0.03, 0.7, [0, 0, 0.01], NAVY, 0, 8);
  a.cylinder(0.24, 0.025, [0, 0, 0], NAVY, 0.008, 16);
  for (let i = 0; i < 3; i += 1) {
    a.at([Math.sin(i * 2.1) * 0.72, Math.cos(i * 2.1) * 0.72, 0], [0, 0, -i * 2.1], () => {
      const color = [0xc7583f, 0xe0b23e, 0x5f8079][i]!;
      a.box([0.4, 0.4, 0.04], [0, 0, 0.45], color, 0.018);
      a.box([0.38, 0.04, 0.2], [0, 0.235, 0.74], color, 0.018);
      for (const x of [-0.17, 0.17]) for (const y of [-0.17, 0.17]) a.tube([[x * 0.8, y * 0.8, 0.44], [x * 1.15, y * 1.15, 0]], 0.012, NAVY, 5);
      for (const x of [-0.14, 0.14]) a.tube([[x, 0.17, 0.44], [x, 0.245, 0.7]], 0.011, NAVY, 5);
    });
  }
  return a;
}

function directory(): Carver {
  const a = new Carver(3605, 0.25);
  a.box([0.9, 0.5, 0.08], [0, 0, 0.04], NAVY, 0.02);
  a.box([0.78, 0.14, 1.75], [0, 0, 0.95], NAVY, 0.03);
  a.box([0.68, 0.01, 1.5], [0, -0.073, 1.0], CREAM);
  for (let level = 0; level < MALL.storeys; level += 1) {
    const z = 0.5 + level * 0.42;
    a.box([0.5, 0.012, 0.2], [0.04, -0.08, z], [0xe0b23e, 0x5f8079, 0xc7583f][level]!, 0.004);
    a.box([0.18, 0.014, 0.09], [0.04, -0.084, z], CREAM);
    a.write(String(level), 0.11, [-0.27, -0.084, z], NAVY, [0, 0, 0], 0.009);
  }
  a.ball(0.035, [0.02, -0.09, 0.44], 0xd9553a, 2, LIT);
  return a;
}

function bin(): Carver {
  const a = new Carver(3606, 0.25);
  for (const [x, color] of [[-0.2, 0x5f8079], [0.2, 0xe0b23e]] as const) {
    a.box([0.38, 0.38, 0.85], [x, 0, 0.43], CREAM, 0.03);
    a.box([0.36, 0.36, 0.04], [x, 0, 0.87], color, 0.012);
    a.cylinder(0.1, 0.012, [x, 0, 0.888], 0x22252b, 0, 14);
  }
  return a;
}

export const FURNITURE_PROPS: Readonly<Record<string, () => Carver>> = {
  mall_round_bench: () => planterBench(1.55),
  mall_small_bench: () => planterBench(1.15),
  mall_island: island,
  mall_sofa: sofa,
  mall_table: table,
  mall_directory: directory,
  mall_bins: bin,
};

interface Put {
  readonly asset: string;
  readonly at: readonly [number, number];
  readonly level: Level;
  readonly turn?: number;
  readonly up?: number;
  readonly scale?: number;
  readonly isPlant?: true;
}

const plant = (asset: string, at: Put["at"], level: Level, up: number, scale = 1, turn = 0): Put => ({ asset, at, level, up, scale, turn, isPlant: true });

const TREE_SPOT = [4.2, -6.2] as const;
const SMALL_SPOT = [-4.4, -7.4] as const;

const around = (asset: string, [x, z]: Put["at"], level: Level, up: number, count: number, radius: number, scale: number): Put[] =>
  Array.from({ length: count }, (_, i) => plant(asset, [x + Math.sin((i / count) * Math.PI * 2) * radius, z + Math.cos((i / count) * Math.PI * 2) * radius], level, up, scale, i));

const troughPlants = (level: Level): Put[] =>
  troughsAt(level).flatMap(({ x, z, isAlongX }, k) =>
    [-0.72, 0, 0.72].map((shift, i) => plant((i + k) % 4 === 1 ? "salvia" : "fern", isAlongX ? [x + shift, z] : [x, z + shift], level, 0.25, (i + k) % 4 === 1 ? 0.8 : 0.72, k + i * 2)),
  );

export const FURNISHED: readonly Put[] = [
  { asset: "mall_round_bench", at: TREE_SPOT, level: 0 },
  plant("linden", TREE_SPOT, 0, 0.62, 1.3),
  ...around("fern", TREE_SPOT, 0, 0.62, 6, 0.68, 0.62),
  { asset: "mall_small_bench", at: SMALL_SPOT, level: 0 },
  plant("cherry", SMALL_SPOT, 0, 0.6, 0.86),
  ...around("fern", SMALL_SPOT, 0, 0.6, 4, 0.38, 0.46),
  { asset: "mall_island", at: [-5.2, -17.6], level: 0, turn: Math.PI / 2 },
  ...[-1.2, -0.4, 0.4, 1.2].map((z, i) => plant(i % 2 ? "fern" : "moor_grass", [-5.2, -17.6 + z], 0, 0.66, i % 2 ? 0.7 : 0.6, i)),
  { asset: "mall_directory", at: [-4.7, -2.7], level: 0, turn: 0.3 },
  { asset: "mall_bins", at: [8.9, -21.6], level: 0, turn: -Math.PI / 2 },
  { asset: "mall_sofa", at: [-3.4, -1.1], level: 1, turn: Math.PI },
  { asset: "mall_sofa", at: [0, -1.1], level: 1, turn: Math.PI },
  { asset: "mall_sofa", at: [3.4, -1.1], level: 1, turn: Math.PI },
  ...([[12.4, -4.2], [14.1, -7.1], [12.3, -10.3], [14.2, -13.4], [12.5, -16.6], [14, -19.8], [12.4, -23.1]] as const).map((at, i): Put => ({ asset: "mall_table", at, level: 2, turn: i * 1.3 })),
  ...[-3.4, 0, 3.4].map((x): Put => ({ asset: "mall_table", at: [x, -1.5], level: 2, turn: Math.PI })),
  ...troughPlants(1),
  ...troughPlants(2),
];

export function placeFurniture(isPlant: boolean): Placement[] {
  return FURNISHED.filter((put) => (put.isPlant === true) === isPlant).map(({ asset, at: [x, z], level, turn = 0, up = 0, scale = 1 }) => ({ asset, x, y: level * MALL.storey + up, z, rotY: turn, scale }));
}
