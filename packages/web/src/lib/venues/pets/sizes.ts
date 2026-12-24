import type { Vec } from "../../world/sculptor.ts";
import type { Storefront } from "../storefront.ts";

export const ROOM = { w: 10, d: 12, height: 4.2 } as const;
export const PET_SHOP = { room: ROOM, door: { x: 0, y: 0, w: 1.6, h: 2.4 }, windows: [-2.85, 2.85].map((x) => ({ x, y: 0.55, w: 3.3, h: 1.85 })) } as const satisfies Storefront;
export const LEDGE = 2.68;
export const BEAMS = { top: 3.62, at: [-2.6, -5.2, -7.8, -10.4] } as const;
export const RING = { x: 0, z: -5.2, inner: 1.45, outer: 2.35, gap: 0.42, floor: 0.45, water: 1.62, lid: 1.8, arch: { low: 2.2, high: 2.86 }, tower: 0.24 } as const;
export const LAP = 2.85;
export const MEADOW = { x0: -4.85, x1: -3.6, z0: -7.2, z1: -3.5, floor: 0.55, wall: 0.86, ramp: 1, door: { x: -4.2, w: 0.42 } } as const;
export const RUN = { x0: -4.75, x1: 2.42, z0: -11.8, z1: -8.75, fence: 0.55, door: { x: -1.9, w: 0.95 }, course: -11.3 } as const;
export const HURDLES = [{ x: -3.1, high: 0.16 }, { x: -1.9, high: 0.24 }, { x: -0.7, high: 0.32 }, { x: 0.5, high: 0.42 }] as const;
export const HURDLE = 0.62;
export const DEN = { x0: 2.5, x1: 5, z0: -12, z1: -9, height: 2.8, door: { x: 3.5, w: 0.95, h: 2.1 } } as const;
export const TREE = { x: 3.95, z: -5.6 } as const;
export const CAGE = { x: 4.5, z: -3.1, top: 0.86, w: 0.8, d: 0.5, h: 0.5 } as const;
export const WHEEL = { x: 0.2, up: 0.22, radius: 0.15 } as const;
export const SHELF = { w: 1.2, boards: [0.42, 0.92, 1.42] } as const;
export const BRANCHES: readonly Vec[] = [[-0.62, 1.52, 0.1], [0.5, 1.74, 0.34], [0.05, 2.06, -0.42], [-0.34, 2.3, 0.22], [0.44, 2.46, -0.1]];
