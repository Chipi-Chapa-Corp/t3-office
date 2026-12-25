import type { Block } from "../../../elsewhere/elsewhere.ts";
import type { Vec } from "../../../world/sculptor.ts";
import { SCALES, type Size } from "./size.ts";

export const HALL = { half: 2.5, back: -4.6, front: 4.6, tall: 3.2 } as const;
export const TABLE = { at: [0, 0, -1.4], radius: 0.42, top: 0.86 } as const;
export const KEY: Vec = [0.14, TABLE.top + 0.01, TABLE.at[2] + 0.08];
export const BOTTLE: Vec = [-0.16, TABLE.top, TABLE.at[2] - 0.06];
export const CAKE: Vec = [0.05, 0, TABLE.at[2] + 0.12];
export const LITTLE = { x: 1.2, half: 0.16, tall: 0.4, deep: 0.5 } as const;
export const GARDEN = { half: 1.55, x: LITTLE.x, back: HALL.back - LITTLE.deep - 3.4, front: HALL.back - LITTLE.deep } as const;
export const POND = { x: GARDEN.x, z: (GARDEN.back + GARDEN.front) / 2, radius: 0.42 } as const;

export const ROSES: readonly Vec[] = [
  [-1.05, 0.34, -0.55], [-1.18, 0.27, -0.42], [-0.92, 0.25, -0.44], [1.05, 0.34, -0.7], [1.2, 0.26, -0.6], [0.9, 0.25, -0.58],
  [-1.0, 0.33, -2.75], [-1.14, 0.25, -2.62], [1.02, 0.34, -2.6], [0.88, 0.26, -2.46], [1.18, 0.27, -2.44], [-0.86, 0.26, -2.6],
].map(([x, up, z]) => [GARDEN.x + x!, up!, GARDEN.front + z!]);
export const BUSHES: readonly (readonly [x: number, z: number])[] = [[-1.05, -0.62], [1.05, -0.77], [-1, -2.82], [1.02, -2.67]].map(([x, z]) => [GARDEN.x + x!, GARDEN.front + z!]);

type Flat = readonly [x0: number, x1: number, z0: number, z1: number, top: number];

const TALL = 4;

function solids(size: Size): readonly Flat[] {
  const { half, back, front, tall } = HALL;
  const [left, right] = [LITTLE.x - LITTLE.half, LITTLE.x + LITTLE.half];
  const table: Flat[] =
    size === "small"
      ? [[-0.05, 0.05, TABLE.at[2] - 0.3, TABLE.at[2] - 0.2, TABLE.top], [-0.3, -0.2, TABLE.at[2] + 0.1, TABLE.at[2] + 0.2, TABLE.top], [0.2, 0.3, TABLE.at[2] + 0.1, TABLE.at[2] + 0.2, TABLE.top]]
      : [[-TABLE.radius * 0.8, TABLE.radius * 0.8, TABLE.at[2] - TABLE.radius * 0.8, TABLE.at[2] + TABLE.radius * 0.8, TABLE.top]];
  return [
    [-half - 1, -half, back, front, tall],
    [half, half + 1, back, front, tall],
    [-half - 1, half + 1, front, front + 1, tall],
    [-half - 1, left, back - LITTLE.deep, back, tall],
    [right, half + 1, back - LITTLE.deep, back, tall],
    [GARDEN.x - GARDEN.half - 1, GARDEN.x - GARDEN.half, GARDEN.back, GARDEN.front, tall],
    [GARDEN.x + GARDEN.half, GARDEN.x + GARDEN.half + 1, GARDEN.back, GARDEN.front, tall],
    [GARDEN.x - GARDEN.half - 1, GARDEN.x + GARDEN.half + 1, GARDEN.back - 1, GARDEN.back, tall],
    [POND.x - POND.radius * 0.75, POND.x + POND.radius * 0.75, POND.z - POND.radius * 0.75, POND.z + POND.radius * 0.75, 0.2],
    ...BUSHES.map(([x, z]): Flat => [x - 0.05, x + 0.05, z - 0.05, z + 0.05, 0.3]),
    ...table,
  ];
}

function scaled([x0, x1, z0, z1, top]: Flat, size: Size): Block {
  const scale = SCALES[size];
  return { from: [x0 * scale, 0, z0 * scale], to: [x1 * scale, Math.max(TALL, top * scale), z1 * scale] };
}

const SIZES = Object.keys(SCALES) as Size[];

export type Gate = `${Size}_${number}` | `${Size}_door`;

export const GATES: Readonly<Record<Gate, Block>> = Object.fromEntries(
  SIZES.flatMap((size) => [
    ...solids(size).map((flat, i) => [`${size}_${i}`, scaled(flat, size)] as const),
    [`${size}_door`, scaled([LITTLE.x - LITTLE.half, LITTLE.x + LITTLE.half, HALL.back - 0.06, HALL.back, LITTLE.tall], size)] as const,
  ]),
) as Record<Gate, Block>;

export function isShut(gate: Gate, size: Size, isUnlocked: boolean): boolean {
  if (!gate.startsWith(`${size}_`)) return false;
  return gate !== `${size}_door` || size !== "small" || !isUnlocked;
}
