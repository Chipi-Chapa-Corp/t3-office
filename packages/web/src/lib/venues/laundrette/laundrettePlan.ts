import type { Footing } from "../../world/plan.ts";

export const ROOM = { w: 9.2, d: 9.4, height: 3.6, wall: 0.16, front: 0.3 } as const;
export const INSIDE = { side: ROOM.w / 2 - ROOM.wall, back: ROOM.d - ROOM.wall } as const;
export const DOORWAY = { x: 2.75, w: 1.3, h: 2.3 } as const;
export const WINDOW = { x0: -4.1, x1: 1.75, sill: 0.62, top: 2.62, panes: 4 } as const;
export const WASHERS = { columns: 5, rows: 2, w: 0.94, h: 1.04, depth: 0.86, plinth: 0.14, from: 1.95 } as const;
export const PORTHOLE = { radius: 0.31, up: 0.46 } as const;
export const DRUM = { radius: 0.37, depth: 0.52 } as const;
export const STAND = { tiers: 3, tread: 0.74, rise: 0.4, from: 2.3, length: 4.5 } as const;
export const WHEEL = { x: -2.55, radius: 1.2, up: 1.34, depth: 0.98, house: 1.12 } as const;
export const BAR = { x: 1.75, w: 3.2, out: 1.9 } as const;
export const RAIL = { up: 3.3, x: 0.55, half: 0.75, from: 1.7, to: 6.6, hangers: 22 } as const;

export interface Room extends Footing {
  readonly y: number;
}

export interface Porthole {
  readonly x: number;
  readonly into: number;
  readonly up: number;
}

export const PORTHOLES: readonly Porthole[] = Array.from({ length: WASHERS.columns * WASHERS.rows }, (_, i) => ({
  x: -INSIDE.side + WASHERS.depth,
  into: WASHERS.from + ((i % WASHERS.columns) + 0.5) * WASHERS.w,
  up: WASHERS.plinth + Math.floor(i / WASHERS.columns) * WASHERS.h + PORTHOLE.up,
}));
