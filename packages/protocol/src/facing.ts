import { z } from "zod";

export const FacingSchema = z.enum(["up", "down", "left", "right"]);
export type Facing = z.infer<typeof FacingSchema>;
