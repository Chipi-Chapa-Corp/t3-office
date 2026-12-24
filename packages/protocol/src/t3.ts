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

export const T3RuntimeModeSchema = z.enum([
  "approval-required",
  "auto-accept-edits",
  "auto",
  "full-access",
]);
export type T3RuntimeMode = z.infer<typeof T3RuntimeModeSchema>;

export const T3InteractionModeSchema = z.enum(["default", "plan"]);
export type T3InteractionMode = z.infer<typeof T3InteractionModeSchema>;

export const T3ModelOptionValueSchema = z.union([z.string(), z.boolean()]);
export type T3ModelOptionValue = z.infer<typeof T3ModelOptionValueSchema>;

export const T3ModelOptionSchema = z.object({
  id: z.string().min(1),
  values: z.array(T3ModelOptionValueSchema),
  default: T3ModelOptionValueSchema.optional(),
});
export type T3ModelOption = z.infer<typeof T3ModelOptionSchema>;

export const T3ModelDescriptorSchema = z.object({
  id: z.string().min(1),
  label: z.string().optional(),
  options: z.array(T3ModelOptionSchema).optional(),
  favorite: z.boolean().optional(),
});
export type T3ModelDescriptor = z.infer<typeof T3ModelDescriptorSchema>;

export const T3ProviderDescriptorSchema = z.object({
  providerInstanceId: z.string().min(1),
  driverKind: z.string().min(1),
  displayName: z.string().min(1),
  models: z.array(T3ModelDescriptorSchema).default([]),
  runtimeModes: z.array(T3RuntimeModeSchema).optional(),
});
export type T3ProviderDescriptor = z.infer<typeof T3ProviderDescriptorSchema>;

export const T3ModelSelectionSchema = z.object({
  provider: z.string().optional(),
  instanceId: z.string().optional(),
  model: z.string().min(1),
  options: z.record(z.string(), T3ModelOptionValueSchema).optional(),
});
export type T3ModelSelection = z.infer<typeof T3ModelSelectionSchema>;

export const T3ThreadConfigSchema = z.object({
  modelSelection: T3ModelSelectionSchema,
  runtimeMode: T3RuntimeModeSchema,
  interactionMode: T3InteractionModeSchema,
});
export type T3ThreadConfig = z.infer<typeof T3ThreadConfigSchema>;

export const T3ProjectSchema = z.object({
  id: z.string(),
  name: z.string(),
  path: z.string(),
});
export type T3Project = z.infer<typeof T3ProjectSchema>;

export const AgentStandKindSchema = z.enum(["media", "browser", "device"]);
export type AgentStandKind = z.infer<typeof AgentStandKindSchema>;

export const T3BrowserTabViewportSchema = z.object({
  width: z.number().int().positive(),
  height: z.number().int().positive(),
});
export type T3BrowserTabViewport = z.infer<typeof T3BrowserTabViewportSchema>;

export const T3BrowserTabSchema = z.object({
  id: z.string(),
  title: z.string(),
  url: z.string(),
  screenshotUrl: z.string().nullable().default(null),
  active: z.boolean().default(false),
  loading: z.boolean().default(false),
  viewport: T3BrowserTabViewportSchema.nullable().optional(),
  updatedAt: z.string(),
});
export type T3BrowserTab = z.infer<typeof T3BrowserTabSchema>;

export const T3DevicePlatformSchema = z.enum(["ios", "android", "other"]);
export type T3DevicePlatform = z.infer<typeof T3DevicePlatformSchema>;

export const T3DeviceStatusSchema = z.enum(["booted", "open", "idle", "offline"]);
export type T3DeviceStatus = z.infer<typeof T3DeviceStatusSchema>;

export const T3DeviceSessionSchema = z.object({
  id: z.string(),
  hostId: z.string().nullable().default(null),
  hostLabel: z.string().nullable().optional(),
  name: z.string(),
  platform: T3DevicePlatformSchema.default("other"),
  osVersion: z.string().nullable().default(null),
  status: T3DeviceStatusSchema.default("open"),
  physical: z.boolean().default(false),
  screenshotUrl: z.string().nullable().default(null),
  updatedAt: z.string(),
});
export type T3DeviceSession = z.infer<typeof T3DeviceSessionSchema>;

export const T3StandSummarySchema = z.object({
  mediaCount: z.number().int().nonnegative(),
  browserTabCount: z.number().int().nonnegative(),
  deviceCount: z.number().int().nonnegative(),
  stands: z.array(AgentStandKindSchema),
});
export type T3StandSummary = z.infer<typeof T3StandSummarySchema>;

export function computeStandKinds(counts: {
  readonly mediaCount: number;
  readonly browserTabCount: number;
  readonly deviceCount: number;
}): AgentStandKind[] {
  const stands: AgentStandKind[] = [];
  if (counts.mediaCount > 1) {
    stands.push("media");
  }
  if (counts.browserTabCount > 0) {
    stands.push("browser");
  }
  if (counts.deviceCount > 0) {
    stands.push("device");
  }
  return stands;
}

export function createStandSummary(counts: {
  readonly mediaCount: number;
  readonly browserTabCount: number;
  readonly deviceCount: number;
}): T3StandSummary {
  const mediaCount = Math.max(0, Math.floor(counts.mediaCount));
  const browserTabCount = Math.max(0, Math.floor(counts.browserTabCount));
  const deviceCount = Math.max(0, Math.floor(counts.deviceCount));
  return {
    mediaCount,
    browserTabCount,
    deviceCount,
    stands: computeStandKinds({ mediaCount, browserTabCount, deviceCount }),
  };
}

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
  mediaCount: z.number().int().nonnegative().optional(),
  browserTabCount: z.number().int().nonnegative().optional(),
  deviceCount: z.number().int().nonnegative().optional(),
  stands: z.array(AgentStandKindSchema).optional(),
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
  runtimeMode: T3RuntimeModeSchema.optional(),
  interactionMode: T3InteractionModeSchema.optional(),
  subagents: z.array(T3SubagentNodeSchema),
  mediaCount: z.number().int().nonnegative().optional(),
  browserTabCount: z.number().int().nonnegative().optional(),
  deviceCount: z.number().int().nonnegative().optional(),
  stands: z.array(AgentStandKindSchema).optional(),
});
export type T3ThreadSummary = z.infer<typeof T3ThreadSummarySchema>;

export const T3AttachmentKindSchema = z.enum(["image", "video", "audio", "file"]);
export type T3AttachmentKind = z.infer<typeof T3AttachmentKindSchema>;

export function detectMediaKind(src: string): T3AttachmentKind {
  const clean = src.split("?")[0]?.split("#")[0]?.toLowerCase() ?? "";
  if (/\.(mp4|webm|mov|m4v|ogv|mkv)$/.test(clean)) return "video";
  if (/\.(mp3|wav|ogg|m4a|flac|aac|opus)$/.test(clean)) return "audio";
  if (/\.(pdf|zip|tar|gz|dmg|apk)$/.test(clean)) return "file";
  return "image";
}

export const StandMediaSchema = z.object({
  url: z.string(),
  name: z.string(),
  kind: z.enum(["image", "video", "audio"]),
  group: z.string(),
});
export type StandMedia = z.infer<typeof StandMediaSchema>;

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
  position: z.number().int().optional(),
  senderThreadId: z.string().optional(),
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
  position: z.number().int().optional(),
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
  localSpeechReady: z.boolean().optional(),
  ttsAvailable: z.boolean(),
  projects: z.array(T3ProjectSchema),
  providers: z.array(T3ProviderDescriptorSchema).default([]),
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

export interface T3ReadThreadResult {
  readonly messages: T3Message[];
  readonly subagents: T3SubagentNode[];
  readonly activity: T3ActivityItem[];
  readonly browserTabs: T3BrowserTab[];
  readonly devices: T3DeviceSession[];
  readonly standSummary: T3StandSummary;
  readonly threadStatus: T3ThreadStatus | null;
  readonly threadConfig: T3ThreadConfig | null;
  readonly pendingRequestCount: number;
}
