import type { Vec } from "../world/sculptor.ts";

export const GOOSE = {
  neck: [0, 0.42, 0.19] as Vec,
  beak: [0, 0.345, 0.085] as Vec,
  grip: [0, 0.335, 0.165] as Vec,
  shoulder: [0.118, 0.43, 0.13] as Vec,
  hip: [0.07, 0.2, 0.005] as Vec,
} as const;

export const SNITCH = { root: [0.066, 0.03, -0.01] as Vec } as const;

export const RUNE_GATE = { middle: [0, 1.05, 0] as Vec, radius: 0.7 } as const;

export const RAVEN = { perch: [0, 1.95, 0] as Vec } as const;
