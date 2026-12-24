import { z } from "zod";

const IndexSchema = z.number().int().nonnegative();

export const LateVehicleSchema = z.object({
  vehicle: IndexSchema,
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
