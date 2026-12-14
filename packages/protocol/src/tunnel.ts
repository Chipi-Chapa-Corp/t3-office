import { z } from "zod";

export const TunnelToServerMessageSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("tunnel_hello"),
    hostName: z.string().min(1).max(64),
    ownerName: z.string().min(1).max(32),
    ownerUserId: z.string().optional(),
    secret: z.string().optional(),
  }),
  z.object({
    type: z.literal("http_res"),
    reqId: z.string(),
    status: z.number().int(),
    headers: z.record(z.string()),
    bodyBase64: z.string(),
  }),
  z.object({
    type: z.literal("http_err"),
    reqId: z.string(),
    message: z.string(),
  }),
  z.object({
    type: z.literal("ws_opened"),
    streamId: z.string(),
  }),
  z.object({
    type: z.literal("ws_frame"),
    streamId: z.string(),
    isBinary: z.boolean(),
    dataBase64: z.string(),
  }),
  z.object({
    type: z.literal("ws_close"),
    streamId: z.string(),
    code: z.number().int().optional(),
    reason: z.string().optional(),
  }),
]);
export type TunnelToServerMessage = z.infer<typeof TunnelToServerMessageSchema>;

export const ServerToTunnelMessageSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("tunnel_welcome"),
    hostId: z.string(),
  }),
  z.object({
    type: z.literal("http_req"),
    reqId: z.string(),
    method: z.string(),
    path: z.string(),
    headers: z.record(z.string()),
    bodyBase64: z.string().optional(),
  }),
  z.object({
    type: z.literal("ws_open"),
    streamId: z.string(),
    path: z.string(),
    headers: z.record(z.string()),
  }),
  z.object({
    type: z.literal("ws_frame"),
    streamId: z.string(),
    isBinary: z.boolean(),
    dataBase64: z.string(),
  }),
  z.object({
    type: z.literal("ws_close"),
    streamId: z.string(),
    code: z.number().int().optional(),
    reason: z.string().optional(),
  }),
]);
export type ServerToTunnelMessage = z.infer<typeof ServerToTunnelMessageSchema>;
