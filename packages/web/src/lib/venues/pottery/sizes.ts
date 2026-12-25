import type { Vec } from "../../world/sculptor.ts";

export const SHOP_ROOM = { halfWidth: 3.8, back: -9.4, front: -0.2, height: 3.6 } as const;
export const THICK = 0.16;
export const DOOR = { x: 2.3, y: 0, w: 1.4, h: 2.35 } as const;
export const WINDOW = { x: -1.35, y: 0.55, w: 4.3, h: 2.2 } as const;
export const PLATFORM = { width: 4.55, depth: 2.7, height: 0.26, out: -1.7, step: { width: 1.3, tread: 0.42, aside: 0.2 } } as const;
export const WHEEL = { head: 0.5, radius: 0.165, flywheel: 0.41 } as const;
export const TUBS = { across: 0.56, height: 0.62, inner: 0.2, ahead: -0.02 } as const;
export const RACK = { width: 1.36, depth: 0.42, boards: [0.32, 0.76, 1.2, 1.64, 2.08] } as const;
export const KILN = { radius: 1.24, height: 3.62, sill: 0.12, floor: 0.13, shelves: [0.62, 1.02, 1.42], stand: -0.66, mouth: { half: 0.5, spring: 1.4, crown: 1.95 } } as const;
export const KILN_AT: Vec = [0.25, 0, -5.75];
export const WHEELS: readonly Vec[] = [[-2.75, PLATFORM.height, -1.25], [-0.75, PLATFORM.height, -1.25]];
export const BESIDE_THE_WHEELS: Vec = [-1.75, PLATFORM.height, -2.35];
