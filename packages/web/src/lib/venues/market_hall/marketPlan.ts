import type { Quad } from "../../world/plan.ts";

export const MARKET = { w: 24, d: 34, wall: 0.3 } as const;
export const NAVE = { half: 5.5, eaves: 9, ridge: 12, windows: 6.9 } as const;
export const GALLERY = { y: 3.6, height: 6.5 } as const;
export const RIGHT_AISLE = 5;
export const FREE_WALL = 2.6;
export const BAY = MARKET.d / 8;
export const COLUMN = { thick: 0.3, spots: Array.from({ length: 7 }, (_, i) => -(i + 1) * BAY) } as const;

export const INSIDE: Quad = { x0: MARKET.wall - MARKET.w / 2, x1: MARKET.w / 2 - MARKET.wall, z0: MARKET.wall - MARKET.d, z1: -MARKET.wall };
export const FRONT_DOOR = { x0: -2.6, x1: 2.6, h: 3.6 } as const;
export const BACK_DOOR = { x0: -1.6, x1: 1.6, h: 3 } as const;
export const SIDE_DOOR = { z0: -18.6, z1: -15.4, h: 3 } as const;
export const STAIR: Quad = { x0: -11.5, x1: -9.9, z0: -33.8, z1: -27.9 };
export const CELLAR_HATCH: Quad = { x0: 9.9, x1: 11.1, z0: -33.4, z1: -30 };
export const CHIMNEYS = [{ x: 10.9, z: -8.5 }, { x: -10.9, z: -6.4 }] as const;
