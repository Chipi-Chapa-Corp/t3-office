import { z } from "zod";

export const T3HostModeSchema = z.enum(["direct", "tunnel", "demo"]);
export type T3HostMode = z.infer<typeof T3HostModeSchema>;

export const T3ThreadStatusSchema = z.enum([
  "idle",
  "preparing",
  "queued",
  "starting",
  "running",
  "waiting",
  "completed",
  "interrupted",
  "failed",
  "cancelled",
  "rolled_back",
]);
export type T3ThreadStatus = z.infer<typeof T3ThreadStatusSchema>;

export const T3SendModeSchema = z.enum(["auto", "steer", "queue", "restart"]);
export type T3SendMode = z.infer<typeof T3SendModeSchema>;

export const T3ProjectSchema = z.object({
  id: z.string(),
  name: z.string(),
  path: z.string(),
});
export type T3Project = z.infer<typeof T3ProjectSchema>;

export const T3SubagentNodeSchema = z.object({
  id: z.string(),
  parentThreadId: z.string(),
  childThreadId: z.string().nullable(),
  title: z.string(),
  role: z.string(),
  status: T3ThreadStatusSchema,
  writable: z.boolean(),
  provider: z.string().nullable().default(null),
  lastActivity: z.string().nullable(),
});
export type T3SubagentNode = z.infer<typeof T3SubagentNodeSchema>;

export const T3ThreadSummarySchema = z.object({
  id: z.string(),
  hostId: z.string(),
  projectId: z.string(),
  projectName: z.string(),
  title: z.string(),
  status: T3ThreadStatusSchema,
  updatedAt: z.string(),
  model: z.string().nullable(),
  provider: z.string().nullable().default(null),
  branch: z.string().nullable(),
  lastActivity: z.string().nullable(),
  subagents: z.array(T3SubagentNodeSchema),
});
export type T3ThreadSummary = z.infer<typeof T3ThreadSummarySchema>;

export const T3AttachmentKindSchema = z.enum(["image", "video", "audio", "file"]);
export type T3AttachmentKind = z.infer<typeof T3AttachmentKindSchema>;

export const T3AttachmentSchema = z.object({
  id: z.string(),
  name: z.string(),
  mimeType: z.string(),
  url: z.string(),
  kind: T3AttachmentKindSchema,
  sizeBytes: z.number().int().nonnegative().optional(),
});
export type T3Attachment = z.infer<typeof T3AttachmentSchema>;

export const T3MessageSchema = z.object({
  id: z.string(),
  role: z.enum(["user", "assistant", "system", "tool"]),
  author: z.string().nullable(),
  text: z.string(),
  createdAt: z.string(),
  attachments: z.array(T3AttachmentSchema),
  toolName: z.string().nullable(),
  status: z.string().nullable(),
});
export type T3Message = z.infer<typeof T3MessageSchema>;

export const T3ActivityKindSchema = z.enum([
  "reasoning",
  "tool",
  "command",
  "file",
  "plan",
  "media",
  "other",
]);
export type T3ActivityKind = z.infer<typeof T3ActivityKindSchema>;

export const T3ActivityItemSchema = z.object({
  id: z.string(),
  kind: T3ActivityKindSchema,
  status: z.string(),
  title: z.string(),
  detail: z.string().nullable(),
  updatedAt: z.string(),
});
export type T3ActivityItem = z.infer<typeof T3ActivityItemSchema>;

export const T3HostSummarySchema = z.object({
  id: z.string(),
  name: z.string(),
  ownerName: z.string(),
  ownerUserId: z.string().nullable().optional(),
  mode: T3HostModeSchema,
  connected: z.boolean(),
  enabled: z.boolean().default(true),
  speechAvailable: z.boolean(),
  ttsAvailable: z.boolean(),
  projects: z.array(T3ProjectSchema),
  threadsCount: z.number().int().nonnegative(),
  lastError: z.string().nullable(),
});
export type T3HostSummary = z.infer<typeof T3HostSummarySchema>;

export const UploadAttachmentInputSchema = z.object({
  name: z.string().min(1),
  mimeType: z.string().min(1),
  base64: z.string().min(1),
});
export type UploadAttachmentInput = z.infer<typeof UploadAttachmentInputSchema>;
