import type { Vec } from "../world/sculptor.ts";

export const GOOSE = {
  neck: [0, 0.42, 0.19] as Vec,
  beak: [0, 0.345, 0.062] as Vec,
  grip: [0, 0.337, 0.158] as Vec,
  shoulder: [0.098, 0.425, 0.125] as Vec,
  hip: [0.072, 0.2, 0.005] as Vec,
  spread: [-Math.PI / 2, 0, Math.PI * 0.62] as Vec,
} as const;

export const SNITCH = { root: [0.066, 0.03, -0.01] as Vec } as const;

export const RUNE_GATE = { middle: [0, 1.05, 0] as Vec, radius: 0.7 } as const;

export const RAVEN = { perch: [0, 1.985, 0] as Vec } as const;
