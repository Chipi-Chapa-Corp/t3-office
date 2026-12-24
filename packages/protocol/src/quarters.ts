import { z } from "zod";

export const QuarterNameSchema = z.enum(["the-mile"]);
export type QuarterName = z.infer<typeof QuarterNameSchema>;

export const OPEN_QUARTERS: readonly QuarterName[] = ["the-mile"];

export interface QuarterGround {
  readonly west: number;
  readonly east: number;
  readonly north: number;
  readonly south: number;
}

export const QUARTER_GROUNDS: Readonly<Record<QuarterName, QuarterGround>> = {
  "the-mile": { west: -119, east: 53, north: 32, south: 219 },
};
