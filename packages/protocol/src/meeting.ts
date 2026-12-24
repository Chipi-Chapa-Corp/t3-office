import { z } from "zod";

export const MeetingPlaceSchema = z.object({ x: z.number(), y: z.number(), seatSlot: z.number().int().nonnegative().nullable() });
export type MeetingPlace = z.infer<typeof MeetingPlaceSchema>;

export const MeetingRobotSchema = z.object({
  hostId: z.string(),
  threadId: z.string(),
  zoneId: z.string(),
  name: z.string(),
  place: MeetingPlaceSchema.nullable(),
  state: z.enum(["listening", "answering", "busy", "failed"]),
});
export type MeetingRobot = z.infer<typeof MeetingRobotSchema>;

export const MeetingMessageSchema = z.object({
  id: z.string(),
  author: z.string(),
  isRobot: z.boolean(),
  text: z.string(),
  at: z.number(),
});
export type MeetingMessage = z.infer<typeof MeetingMessageSchema>;

export const MeetingSchema = z.object({
  id: z.string(),
  topic: z.string(),
  convenerId: z.string(),
  tableId: z.string(),
  since: z.number(),
  isTalking: z.boolean(),
  robots: z.array(MeetingRobotSchema),
  messages: z.array(MeetingMessageSchema),
  minutes: z.string().nullable(),
});
export type Meeting = z.infer<typeof MeetingSchema>;

export const ConveneMeetingSchema = z.object({
  type: z.literal("convene_meeting"),
  tableId: z.string(),
  topic: z.string().trim().min(1).max(500),
  zoneIds: z.array(z.string()),
});

export const SayAtMeetingSchema = z.object({
  type: z.literal("say_at_meeting"),
  meetingId: z.string(),
  text: z.string().trim().min(1).max(4_000),
});

export const DismissMeetingSchema = z.object({
  type: z.literal("dismiss_meeting"),
  meetingId: z.string(),
  wantsMinutes: z.boolean(),
});

export const MeetingsSchema = z.object({ type: z.literal("meetings"), meetings: z.array(MeetingSchema) });
