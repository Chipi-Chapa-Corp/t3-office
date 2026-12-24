import { LANE } from "@t3-office/protocol/bowling";

export const HALL = {
  halfWidth: 4.84,
  height: 4.4,
  drop: 0.68,
  gallery: -4,
  front: -0.3,
  back: -25.6,
} as const;
export const THICK = 0.16;
export const PLINTH = 0.05;
export const DOOR = { x: -2.3, y: HALL.drop, w: 1.7, h: 2.3 } as const;
export const WINDOW = { x: 1.35, y: HALL.drop + 0.55, w: 4.6, h: 1.95 } as const;

export const YARD = {
  middle: (HALL.back - THICK) / 2,
  ground: HALL.drop,
  door: 7.2,
  ball: { at: -7.4, radius: 1.25, depth: 0.525 },
  pins: { from: -5.7, to: 4.4, height: 2.75, depth: 0.18 },
  pipes: { at: [(HALL.back - THICK) / 2 + 0.35, 5.6, (THICK - HALL.back) / 2 - 0.35], reach: 0.1, depth: 0.18 },
  crates: { from: 8.34, to: 9.83, height: 0.92, depth: 0.71 },
} as const;

export const CAPPING = 0.3;
const EDGE = 0.54;
const PITCH = LANE.halfReach * 2 + CAPPING;
export const FOUL_LINE = -10.4;
export const APPROACH = 3.4;
export const LANES: readonly number[] = [0, 1, 2, 3].map((i) => HALL.halfWidth - EDGE - LANE.halfReach - (3 - i) * PITCH);
export const AISLE = LANES[0]! - LANE.halfReach - CAPPING / 2;
export const PAIRS: readonly number[] = [0, 2].map((i) => (LANES[i]! + LANES[i + 1]!) / 2);
export const PAIR_WIDTH = PITCH * 2;
export const STEPS = { risers: 4, tread: 0.3, from: -HALL.halfWidth, width: 1.5 } as const;
export const RIBS: readonly number[] = Array.from({ length: 9 }, (_, i) => HALL.gallery - 1.6 - i * 2.05);
export const MASK = { foot: 0.72, height: 1.25, width: PITCH * 4, out: FOUL_LINE - LANE.headPin + 0.74 } as const;

export function levelAt(across: number, out: number): number {
  if (out > HALL.gallery) return HALL.drop;
  if (across > STEPS.from + STEPS.width) return 0;
  const down = Math.floor((HALL.gallery - out) / STEPS.tread) + 1;
  return down >= STEPS.risers ? 0 : HALL.drop * (1 - down / STEPS.risers);
}
