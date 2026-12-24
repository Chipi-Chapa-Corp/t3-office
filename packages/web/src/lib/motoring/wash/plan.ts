export const WASH_HALL = "wash_hall";
export const HALL = { half: 2.15, wall: 0.24, deep: 7.3, high: 3.15, sill: 0.95 } as const;
export const PIER = { across: HALL.half + 0.17, out: -0.17, radius: 0.34 } as const;
export const WHEEL_STOP = { out: -5.6, half: 1.2, high: 0.2, thick: 0.2 } as const;
export const PORTAL = { inner: 1.42, half: 1.86, depth: 0.62, beam: 2.5, top: 3, deep: -6.75, mouth: -0.7, arch: 0.38 } as const;
export const BRUSH = { radius: 0.4, squash: 0.09, out: 0.74, foot: 0.16, tall: 2.02, across: 1.5, up: 2.1, aside: 1.66, closest: 0.44, lowest: 0.7 } as const;
export const BUTTON = { across: -HALL.half - HALL.wall - 0.4, out: 0.3, up: 1.08 } as const;
export const SIGNAL = { across: PIER.across, out: PIER.out + PIER.radius, up: 2.05 } as const;

export const portalAt = (share: number): number => PORTAL.deep + (PORTAL.mouth - PORTAL.deep) * share;
