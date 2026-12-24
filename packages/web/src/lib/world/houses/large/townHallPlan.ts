export const TOWN_HALL = { w: 30, d: 19.5, wall: 0.4 } as const;
export const EAVES = 13.2;
export const STOREYS = [{ y: 0.6, top: 5.1 }, { y: 5.2, top: 10.1 }, { y: 10.2, top: EAVES }] as const;
export const DOOR = { w: 1.9, h: 3.6, arch: 0.95 } as const;
export const PORTAL = { x: -3, half: 4.5, out: 0.35, bay: 3 } as const;
export const TOWER = { x: 9.8, z: -2.6, half: 3.2, top: 26 } as const;
export const STEPS = { half: 4.7, out: 1.95, treads: 4, cheek: 0.45, cheekTop: 0.95 } as const;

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
  { x0: TOWER.x - TOWER.half, x1: TOWER.x + TOWER.half, out: TOWER.z + TOWER.half, top: NEVER_CLIMBED },
  { x0: PORTAL.x - STEPS.half, x1: PORTAL.x + STEPS.half, out: STEPS.out, top: STOREYS[0].y },
  beside(-1),
  beside(1),
];
