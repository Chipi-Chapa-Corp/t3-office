import fs from "node:fs";
import path from "node:path";
import {
  AvatarStateSchema,
  FurnitureKindSchema,
  MinigameEventMessageSchema,
  T3HostSummarySchema,
  T3ThreadSummarySchema,
} from "@t3-office/protocol";
import { z } from "zod";

export const LIVE_SESSION_TTL_MS = 60_000;

const LiveSessionSchema = z.object({
  savedAt: z.number(),
  avatars: z.array(z.object({ externalUserId: z.string(), avatar: AvatarStateSchema })),
  hosts: z.array(z.object({ summary: T3HostSummarySchema, threads: z.array(T3ThreadSummarySchema) })),
  absentHostIds: z.array(z.string()),
  minigameSnapshots: z.array(
    z.object({
      furnitureId: z.string(),
      kind: FurnitureKindSchema,
      payload: z.record(z.unknown()),
      actorId: z.string(),
      actorName: z.string(),
      updatedAt: z.number(),
      left: z.array(z.string()).default([]),
    }),
  ),
  deliveredGameMessages: z.array(
    z.object({
      deliveryId: z.string(),
      deliveredAt: z.number(),
      event: MinigameEventMessageSchema.nullable(),
    }),
  ),
});
export type LiveSession = z.infer<typeof LiveSessionSchema>;

export function saveLiveSession(filePath: string, session: LiveSession): void {
  try {
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    fs.writeFileSync(filePath, JSON.stringify(session), { mode: 0o600 });
  } catch (error) {
    process.stderr.write(`[t3-office] could not save the live session: ${String(error)}\n`);
  }
}

export function takeLiveSession(filePath: string): LiveSession | null {
  if (!fs.existsSync(filePath)) return null;
  try {
    const session = LiveSessionSchema.parse(JSON.parse(fs.readFileSync(filePath, "utf8")));
    return Date.now() - session.savedAt < LIVE_SESSION_TTL_MS ? session : null;
  } catch (error) {
    process.stderr.write(`[t3-office] could not restore the live session: ${String(error)}\n`);
    return null;
  } finally {
    fs.rmSync(filePath, { force: true });
  }
}
