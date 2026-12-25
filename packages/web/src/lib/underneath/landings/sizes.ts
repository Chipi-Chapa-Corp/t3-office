export const ROOM = { halfWidth: 3.1, halfDepth: 2.6, height: 2.6 } as const;
export const STAIR = { width: 1.5, steps: 16, tread: 0.29, drop: 3.2, headroom: 2.2 } as const;
export const RUN = (STAIR.steps - 1) * STAIR.tread;
export const STOREY = { down: STAIR.drop, out: ROOM.halfDepth * 2 + RUN } as const;
export const GREAT_DOOR = { ajar: 0.36, opens: 1.6, stays: 7.6, shuts: 0.35, noticed: 5, turnsIn: 0.35, wave: 1.5 } as const;
