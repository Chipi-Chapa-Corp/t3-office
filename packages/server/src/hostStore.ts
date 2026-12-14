import fs from "node:fs";
import path from "node:path";
import { FurnitureKindSchema, PlacedFurnitureSchema, type PlacedFurniture } from "@t3-office/protocol";
import { z } from "zod";

const PersistedHostSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  ownerName: z.string().min(1),
  ownerUserId: z.string().nullable().optional(),
  baseUrl: z.string().url(),
  token: z.string().min(1),
  mcpToken: z.string().nullable(),
  enabled: z.boolean().optional(),
});

const PersistedPinSchema = z.object({
  hostId: z.string().min(1),
  threadId: z.string().min(1),
});

const ArchivedFurnitureItemSchema = z.object({
  kind: FurnitureKindSchema,
  rx: z.number(),
  ry: z.number(),
  rotation: z.number(),
});

const ArchivedRoomTemplateSchema = z.object({
  sourceKey: z.string().min(1),
  items: z.array(ArchivedFurnitureItemSchema),
});

const PersistedStateSchema = z.object({
  hosts: z.array(PersistedHostSchema),
  pinnedThreads: z.array(PersistedPinSchema).optional(),
  unlockedThreads: z.array(PersistedPinSchema).optional(),
  furniture: z.array(PlacedFurnitureSchema).optional(),
  archivedRooms: z.array(ArchivedRoomTemplateSchema).optional(),
  roomSlots: z.record(z.string(), z.number().int().nonnegative()).optional(),
});

export type PersistedDirectHost = z.infer<typeof PersistedHostSchema>;
export type PersistedPinnedThread = z.infer<typeof PersistedPinSchema>;
export type ArchivedFurnitureItem = z.infer<typeof ArchivedFurnitureItemSchema>;
export type ArchivedRoomTemplate = z.infer<typeof ArchivedRoomTemplateSchema>;

export interface PersistedOfficeData {
  readonly hosts: PersistedDirectHost[];
  readonly pinnedThreads: PersistedPinnedThread[];
  readonly unlockedThreads: PersistedPinnedThread[];
  readonly furniture: PlacedFurniture[];
  readonly archivedRooms: ArchivedRoomTemplate[];
  readonly roomSlots: Record<string, number>;
}

export class HostStore {
  readonly #filePath: string;

  constructor(filePath: string) {
    this.#filePath = filePath;
  }

  load(): PersistedOfficeData {
    if (!fs.existsSync(this.#filePath)) {
      return {
        hosts: [],
        pinnedThreads: [],
        unlockedThreads: [],
        furniture: [],
        archivedRooms: [],
        roomSlots: {},
      };
    }
    try {
      const raw = JSON.parse(fs.readFileSync(this.#filePath, "utf8")) as unknown;
      const parsed = PersistedStateSchema.safeParse(raw);
      if (!parsed.success) {
        return {
          hosts: [],
          pinnedThreads: [],
          unlockedThreads: [],
          furniture: [],
          archivedRooms: [],
          roomSlots: {},
        };
      }
      return {
        hosts: parsed.data.hosts,
        pinnedThreads: parsed.data.pinnedThreads ?? [],
        unlockedThreads: parsed.data.unlockedThreads ?? [],
        furniture: parsed.data.furniture ?? [],
        archivedRooms: parsed.data.archivedRooms ?? [],
        roomSlots: parsed.data.roomSlots ?? {},
      };
    } catch {
      return {
        hosts: [],
        pinnedThreads: [],
        unlockedThreads: [],
        furniture: [],
        archivedRooms: [],
        roomSlots: {},
      };
    }
  }

  save(data: PersistedOfficeData): void {
    const dir = path.dirname(this.#filePath);
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
    const tmp = `${this.#filePath}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(data, null, 2), { mode: 0o600 });
    fs.renameSync(tmp, this.#filePath);
  }
}
