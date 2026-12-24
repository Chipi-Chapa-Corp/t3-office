export const ROOM = { w: 10.6, d: 12, height: 3.6, wall: 0.16, front: 0.3 } as const;
export const INSIDE = { side: ROOM.w / 2 - ROOM.wall, back: ROOM.d - ROOM.wall } as const;
export const DOORWAY = { w: 1.4, h: 2.3 } as const;
export const WINDOW = { from: 1.05, to: 4.85, sill: 0.62, top: 2.62, panes: 3 } as const;
export const WASHERS = { columns: 6, rows: 2, w: 0.94, h: 1.04, depth: 0.86, plinth: 0.14, from: 2.3 } as const;
export const PORTHOLE = { radius: 0.31, up: 0.46 } as const;
export const HINGE = PORTHOLE.radius + 0.035;
export const DRUM = { radius: 0.37, depth: 0.52 } as const;
export const STAND = { tiers: 3, tread: 0.74, rise: 0.4, from: 2.6, length: 4.9 } as const;
export const WHEEL = { x: -3.4, radius: 1.2, up: 1.34, depth: 0.98, house: 1.12 } as const;
export const BAR = { x: 0.35, w: 3.2, out: 1.9 } as const;
export const BENCH_TOP = 0.4625;
export const LINES = { from: 2.62, to: INSIDE.side, up: 2.12, into: [8.7, 9.7, 10.7], sheet: 1.12, drop: 1.72 } as const;
export const RAIL = { up: 3.42, x: -0.7, half: 0.75, from: 2.1, to: 8.7, hangers: 8 } as const;

export const WASHERS_TOP = WASHERS.plinth + WASHERS.rows * WASHERS.h;
export const SIGN = { up: WASHERS_TOP + 0.42, tall: 0.42 } as const;
export const WET = { w: WASHERS.w, d: 1.26, across: 8, deep: 11 } as const;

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
