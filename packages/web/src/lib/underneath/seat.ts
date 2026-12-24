import type { Vec } from "../world/sculptor.ts";

export interface Habit {
  readonly seed: number;
  readonly girth: number;
  readonly stoop: number;
  readonly hoodFalls: number;
  readonly hoodDepth: number;
}

export const HABITS: readonly Habit[] = [
  { seed: 9601, girth: 0.95, stoop: 0.02, hoodFalls: 0.5, hoodDepth: 0.045 },
  { seed: 9611, girth: 1.08, stoop: 0.07, hoodFalls: -0.7, hoodDepth: 0.03 },
  { seed: 9621, girth: 0.9, stoop: 0.05, hoodFalls: 0.9, hoodDepth: 0.06 },
  { seed: 9631, girth: 1.02, stoop: 0, hoodFalls: -0.35, hoodDepth: 0.05 },
];
export const TASKS = ["stamps", "photograph", "papers"] as const;
export type Task = (typeof TASKS)[number];

export const DESK = { wide: 1.04, deep: 0.6, high: 0.735, out: -0.48 } as const;
export const MACHINE: Vec = [0, DESK.out + 0.06, DESK.high];
export const CARRIAGE: Vec = [0, MACHINE[1] - 0.075, DESK.high + 0.148];
export const PAGE_BEHIND = 0.019;
export const NUMBER = { side: DESK.wide / 2 + 0.004, up: 0.5, out: DESK.out, size: 0.1, apart: 0.078 } as const;

export const sittingHood = ({ stoop }: Habit): Vec => [0, 0.03 - stoop * 1.5, 1.245 - stoop * 0.25];
export const walkingHood = ({ stoop }: Habit): Vec => [0, -stoop * 1.1, 1.635 - stoop * 0.25];

export function stood([across, up, out]: Vec, turn: number, [x, y, z]: Vec, size = 1): Vec {
  const [sin, cos] = [Math.sin(turn), Math.cos(turn)];
  return [across + (x * cos - y * sin) * size, up + z * size, out - (x * sin + y * cos) * size];
}
