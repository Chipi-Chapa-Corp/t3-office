import type { Vec } from "../../../world/sculptor.ts";

export const SIDES = 6;
export const APOTHEM = 3.5;
export const REACH = APOTHEM / Math.cos(Math.PI / 6);
export const SIDE = REACH;
export const WALL = 0.2;
export const STEP = 2 * (APOTHEM + WALL);
export const DOOR = { width: 1.3, height: 2.25 } as const;
export const SHELF = { depth: 0.3, foot: 0.12, pitch: 0.35, rows: 7, width: 0.98 } as const;
export const SHELF_AT = DOOR.width / 2 + 0.1 + SHELF.width / 2;
export const FRIEZE = { up: 2.86, height: 0.34, width: 3.36 } as const;
export const SIGN = { up: 2.45, height: 0.27, width: 1.24 } as const;
export const CEILING = { small: 3.12, usual: 3.9, tall: 8.6 } as const;

export function turnOf(side: number): number {
  return (side * Math.PI) / 3;
}

export function wayTo(side: number, distance: number): Vec {
  return [-Math.sin(turnOf(side)) * distance, 0, -Math.cos(turnOf(side)) * distance];
}

export function across(side: number): number {
  return (side + SIDES / 2) % SIDES;
}
