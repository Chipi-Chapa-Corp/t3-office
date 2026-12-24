import { z } from "zod";

export const MeetingRobotSchema = z.object({
  hostId: z.string(),
  threadId: z.string(),
  zoneId: z.string(),
  name: z.string(),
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
  robots: z.array(MeetingRobotSchema),
  messages: z.array(MeetingMessageSchema),
  minutes: z.string().nullable(),
});
export type Meeting = z.infer<typeof MeetingSchema>;
