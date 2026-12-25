import { z } from "zod";
import { TOWN_SEAT } from "./seats.ts";

const IndexSchema = z.number().int().nonnegative();

export const CAB_SEAT = `${TOWN_SEAT}cab-`;

export const CabOrderSchema = z.object({
  town: z.number(),
  vehicle: IndexSchema,
  lane: IndexSchema,
  skip: IndexSchema,
  turns: z.array(z.object({ junction: IndexSchema.nullable(), lane: IndexSchema })).max(12),
  stays: z.array(z.object({ lane: IndexSchema, along: z.number().nonnegative(), hold: z.number().min(0).max(60) })).max(2),
  at: z.number().nonnegative(),
  speed: z.number().min(0).max(30),
});
export type CabOrder = z.infer<typeof CabOrderSchema>;

export const CabJobSchema = CabOrderSchema.extend({ number: IndexSchema, time: z.number() });
export type CabJob = z.infer<typeof CabJobSchema>;

export const LateVehicleSchema = z.object({
  vehicle: IndexSchema,
  isHired: z.boolean(),
  trip: IndexSchema,
  setOff: z.number(),
  at: z.number().nonnegative(),
  speed: z.number().min(0).max(30),
  called: IndexSchema,
  stood: z.number().nonnegative(),
  granted: IndexSchema,
});
export type LateVehicle = z.infer<typeof LateVehicleSchema>;

export const StreetReportSchema = z.object({
  town: z.number(),
  time: z.number(),
  late: z.array(LateVehicleSchema).max(100),
});
export type StreetReport = z.infer<typeof StreetReportSchema>;
