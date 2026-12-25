import type { Vec } from "../../world/sculptor.ts";
import type { Room } from "../venue.ts";
import { MARBLE, OVEN } from "./sizes.ts";

const STANDS = MARBLE.radius + 0.3;
const PIE_FROM_MIDDLE = 0.71;
const BAKING = [[-0.1, -0.24], [0.26, -0.24], [0.6, -0.2], [0.08, 0.13], [0.44, 0.15]] as const;

export interface Ground {
  readonly at: Vec;
  readonly turn: number;
}

export const TURNS = [-2.1, -1.05, 0, 1.05, 2.1] as const;

const around = (turn: number, away: number, up: number): Ground => ({ at: [MARBLE.across + Math.sin(turn) * away, up, -MARBLE.deep + Math.cos(turn) * away], turn });
export const PLACES = TURNS.map((turn) => around(turn, STANDS, 0));
export const BOARDS = TURNS.map((turn) => around(turn, PIE_FROM_MIDDLE, MARBLE.top));
export const ovenAt = ({ back }: Room): Vec => [OVEN.across, 0, back + OVEN.depth / 2];

export function bakingAt(room: Room, pie: number): Ground {
  const [across, , out] = ovenAt(room);
  const [aside, deep] = BAKING[pie]!;
  return { at: [across + aside, OVEN.floor + 0.012, out - deep], turn: 0 };
}

export const byDistance = (from: number): readonly number[] => TURNS.map((_, i) => i).toSorted((a, b) => Math.abs(a - from) - Math.abs(b - from));
