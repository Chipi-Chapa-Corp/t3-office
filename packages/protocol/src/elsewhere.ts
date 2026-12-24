import { z } from "zod";
import { FacingSchema } from "./facing.ts";

export const LONGEST_DEED = 64;
export const LONGEST_BRIEF = 8_192;
export const MOST_DEEDS = 512;
export const ELSEWHERE_X = -25_000;
export const ELSEWHERE_REACH = 10_000;

export const isElsewhere = (x: number): boolean => x < ELSEWHERE_X + ELSEWHERE_REACH * 1.5;

const WhereaboutsSchema = z.object({ place: z.string().regex(/^[a-z0-9_]{1,32}$/), copy: z.string().regex(/^[a-z0-9]{1,24}$/) });
export type Whereabouts = z.infer<typeof WhereaboutsSchema>;

const SpotSchema = z.object({ x: z.number(), y: z.number(), floor: z.number().int().nonnegative(), facing: FacingSchema });

export const ElsewhereSchema = WhereaboutsSchema.extend({ from: SpotSchema });
export type Elsewhere = z.infer<typeof ElsewhereSchema>;

const what = z.string().regex(/^[ -~]*$/).min(1).max(LONGEST_DEED);
const brief = z.string().max(LONGEST_BRIEF);
const visit = z.number().int().nonnegative();

export const DeedSchema = z.object({ who: z.string(), what, at: z.number() });
export type Deed = z.infer<typeof DeedSchema>;

export const ChronicleSchema = WhereaboutsSchema.extend({ brief, visit, deeds: z.array(DeedSchema) });
export type Chronicle = z.infer<typeof ChronicleSchema>;

export const EnterElsewhereSchema = WhereaboutsSchema.extend({ type: z.literal("enter_elsewhere"), brief, at: SpotSchema });
export type EnterElsewhere = z.infer<typeof EnterElsewhereSchema>;
export const LeaveElsewhereSchema = z.object({ type: z.literal("leave_elsewhere") });
export const TellDeedSchema = z.object({ type: z.literal("tell_deed"), visit, what });
export const RestartElsewhereSchema = z.object({ type: z.literal("restart_elsewhere"), visit, brief });
export type ElsewhereRequest = EnterElsewhere | z.infer<typeof LeaveElsewhereSchema> | z.infer<typeof TellDeedSchema> | z.infer<typeof RestartElsewhereSchema>;

export const ChronicleOpenedSchema = z.object({ type: z.literal("chronicle_opened"), chronicle: ChronicleSchema });
export const DeedToldSchema = WhereaboutsSchema.extend({ type: z.literal("deed_told"), visit, deed: DeedSchema });
