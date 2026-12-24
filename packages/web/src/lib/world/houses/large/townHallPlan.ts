import type { Opening } from "../../masonry.ts";
import type { Quad } from "../../plan.ts";

export const TOWN_HALL = { w: 30, d: 19.5, wall: 0.4 } as const;
export const EAVES = 13.2;
export const STOREYS = [{ y: 0.6, top: 5.1 }, { y: 5.2, top: 10.1 }, { y: 10.2, top: EAVES }] as const;
export const SLAB = 0.3;
export const DOOR = { w: 1.9, h: 3.6, arch: 0.95 } as const;
export const PORTAL = { x: -3, half: 4.5, out: 0.35, bay: 3 } as const;
export const STEPS = { half: 4.7, out: 1.95, treads: 4, cheek: 0.45, cheekTop: 0.95 } as const;
export const BALCONY_DOOR = { w: 1.8, h: 2.6 } as const;

export const TOWER = { x: 9.8, z: -2.6, half: 3.2, top: 26 } as const;
export const DIAL = { y: 23.1, half: 1.6, from: 20.4 } as const;
export const BELFRY = { half: 2.4, y: TOWER.top + SLAB, h: 5, wall: 0.5 } as const;
export const SLITS: readonly Opening[] = [-1.05, 1.05].map((x) => ({ x, y: 14.6, w: 0.75, h: 4.6, arch: 0.37 }));
export const BELL_ARCH: Opening = { x: 0, y: BELFRY.y + 0.6, w: 2.5, h: 3.9, arch: 1.25 };
export const TOWER_DOOR = { w: 1, h: 2.2 } as const;

const { wall } = TOWN_HALL;
const [east, north] = [TOWER.x + TOWER.half - wall, TOWER.z - TOWER.half + wall];
const [bellWest, bellNorth] = [TOWER.x - BELFRY.half + BELFRY.wall, TOWER.z - BELFRY.half + BELFRY.wall];
const HATCH = 1.4;

export const INSIDE: Quad = { x0: wall - TOWN_HALL.w / 2, x1: TOWN_HALL.w / 2 - wall, z0: wall - TOWN_HALL.d, z1: -wall };
export const TOWER_FOOT: Quad = { x0: TOWER.x - TOWER.half, x1: TOWER.x + TOWER.half, z0: TOWER.z - TOWER.half, z1: TOWER.z + TOWER.half };
export const TOWER_INSIDE: Quad = { x0: TOWER_FOOT.x0 + wall, x1: TOWER_FOOT.x1 - wall, z0: TOWER_FOOT.z0 + wall, z1: TOWER_FOOT.z1 - wall };
export const STAIRWELL: Quad = { x0: -7, x1: 1, z0: -18.5, z1: -11.5 };
export const CLOCK_HATCH: Quad = { x0: east - HATCH, x1: east, z0: north, z1: north + HATCH };
export const BELL_HATCH: Quad = { x0: bellWest, x1: bellWest + HATCH, z0: bellNorth, z1: bellNorth + HATCH };

const NEVER_CLIMBED = 9;

export interface Bump {
  readonly x0: number;
  readonly x1: number;
  readonly out: number;
  readonly top: number;
}

const beside = (side: number): Bump => {
  const [near, far] = [PORTAL.x + side * STEPS.half, PORTAL.x + side * (STEPS.half + STEPS.cheek)];
  return { x0: Math.min(near, far), x1: Math.max(near, far), out: STEPS.out, top: STEPS.cheekTop };
};

export const BUMPS: readonly Bump[] = [
  { x0: PORTAL.x - PORTAL.half, x1: PORTAL.x + PORTAL.half, out: PORTAL.out, top: NEVER_CLIMBED },
  { x0: TOWER_FOOT.x0, x1: TOWER_FOOT.x1, out: TOWER_FOOT.z1, top: NEVER_CLIMBED },
  { x0: PORTAL.x - STEPS.half, x1: PORTAL.x + STEPS.half, out: STEPS.out, top: STOREYS[0].y },
  beside(-1),
  beside(1),
];
