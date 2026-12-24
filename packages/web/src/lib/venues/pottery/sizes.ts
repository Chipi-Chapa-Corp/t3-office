import type { Vec } from "../../world/sculptor.ts";

export const PLATFORM = { width: 4.55, depth: 2.7, height: 0.3, step: 1.3 } as const;
export const WHEEL = { head: 0.5, radius: 0.165, flywheel: 0.41 } as const;
export const TUBS = { across: 0.56, height: 0.62, inner: 0.2, ahead: -0.02 } as const;
export const RACK = { width: 1.36, depth: 0.42, boards: [0.32, 0.76, 1.2, 1.64, 2.08] } as const;
export const KILN = { radius: 1.24, height: 3.62, sill: 0.42, floor: 0.4, shelves: [0.42, 0.8, 1.18], mouth: { half: 0.43, spring: 0.98, crown: 1.38 } } as const;
export const KILN_AT: Vec = [0.25, 0, -5.75];
export const WHEELS: readonly Vec[] = [[-2.75, PLATFORM.height, -1.25], [-0.75, PLATFORM.height, -1.25]];
export const BESIDE_THE_WHEELS: Vec = [-1.75, PLATFORM.height, -2.35];
