import type { Carver } from "../carver.ts";
import type { Skin } from "../mesh.ts";
import { type BodyPlan, type Cabin, PAINTED, type Rail } from "./bodyPlan.ts";
import type { Coachwork } from "./coachwork.ts";
import type { Person } from "./people.ts";
import type { Seating } from "./trim.ts";

export const RAILS: readonly Rail[] = [
  { at: 0, side: 0.06, front: 0.1, rear: 0.1 },
  { at: 0.14, side: 0.016, front: 0.035, rear: 0.035 },
  { at: 0.4, side: 0, front: 0, rear: 0 },
  { at: 0.64, side: 0.005, front: 0.014, rear: 0.012 },
  { at: 0.82, side: 0.022, front: 0.055, rear: 0.045 },
  { at: 0.93, side: 0.05, front: 0.12, rear: 0.1 },
  { at: 1, side: 0.09, front: 0.21, rear: 0.18 },
];
export const CRISP: readonly Rail[] = [
  { at: 0, side: 0.05, front: 0.05, rear: 0.05 },
  { at: 0.12, side: 0.008, front: 0.012, rear: 0.012 },
  { at: 0.42, side: 0, front: 0, rear: 0 },
  { at: 0.7, side: 0.004, front: 0.004, rear: 0.004 },
  { at: 0.9, side: 0.018, front: 0.02, rear: 0.016 },
  { at: 0.965, side: 0.034, front: 0.045, rear: 0.036 },
  { at: 1, side: 0.062, front: 0.09, rear: 0.07 },
];
export const SLAB: readonly Rail[] = CRISP.map((rail) => ({ ...rail, side: rail.side * 0.8 }));

export interface Design {
  readonly plan: Omit<BodyPlan, "length" | "half" | "arches"> & { readonly cabin: Cabin };
  readonly skirt?: number;
  readonly archGap: number;
  readonly driver: Person;
  readonly seating: Seating;
  readonly helm: { readonly ahead: number; readonly up: number; readonly tilt: number };
  readonly dash: { readonly ahead: number; readonly half: number; readonly color: number };
  readonly size: number;
  dress(body: Coachwork, a: Carver): void;
}

export const allPainted = (): Skin => PAINTED;
