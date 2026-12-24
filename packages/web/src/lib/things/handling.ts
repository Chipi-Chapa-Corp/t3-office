import type { Vec } from "../world/sculptor.ts";
import type { GoodKind } from "./goodKinds.ts";

export type Handling = "round the body" | "at the side" | "like a staff" | "by the shaft" | "on the palm" | "by the edge" | "with both hands";

export const CLOSES_AROUND = 0.075;
const THIN = 0.06;
const SMALLER_THAN_A_FIST = 0.075;
const FLAT = 0.1;
const TALL_ENOUGH = 0.15;
const ONE_HAND = 0.45;
const WIDE_ABOVE_THE_HAND = 0.3;
const STAFF = { from: 0.6, grip: 0.9, share: 0.6 } as const;
const HELD_AT = [0.45, 0.3, 0.6, 0.15] as const;
const LANKY = 3;
const AROUND_THE_POT = 0.09;
const CLEAR_OF_THE_CUFF = 0.06;

export function gripHeights(kind: GoodKind, [, h]: Vec): readonly number[] {
  if (kind === "pot_plant") return [AROUND_THE_POT];
  return h > STAFF.from ? [Math.min(STAFF.grip, h * STAFF.share)] : HELD_AT.map((share) => h * share);
}

export function handlingOf([w, h, d]: Vec, half: Vec): Handling {
  if (h > STAFF.from && Math.max(half[0], half[2]) < CLOSES_AROUND) return "like a staff";
  if (d > LANKY * Math.max(w, h) && Math.max(half[0], half[1]) < CLOSES_AROUND && d > THIN * 2) return "by the shaft";
  if ((h < THIN && d < ONE_HAND) || Math.max(w, h, d) < SMALLER_THAN_A_FIST) return "on the palm";
  if (w < FLAT && h > TALL_ENOUGH && half[2] > CLOSES_AROUND && h < ONE_HAND && d < ONE_HAND) return "by the edge";
  if (half[0] < CLOSES_AROUND && w < WIDE_ABOVE_THE_HAND && h < STAFF.from && d < ONE_HAND) return half[2] < CLOSES_AROUND && d < WIDE_ABOVE_THE_HAND ? "round the body" : "at the side";
  return "with both hands";
}

export const isSlicedAcross = ([w, h, d]: Vec): boolean => d > LANKY * Math.max(w, h);

export const trayGrip = ([, , d]: Vec): number => -Math.max(0, d / 2 - CLEAR_OF_THE_CUFF);
