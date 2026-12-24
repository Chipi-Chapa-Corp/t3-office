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
  privateThreads: z.array(PersistedPinSchema).optional(),
  furniture: z.array(PlacedFurnitureSchema).optional(),
  archivedRooms: z.array(ArchivedRoomTemplateSchema).optional(),
  roomSlots: z.record(z.string(), z.number().int().nonnegative()).optional(),
  cubicleSeats: z.record(z.string(), z.array(z.string())).optional(),
});

export type PersistedDirectHost = z.infer<typeof PersistedHostSchema>;
export type PersistedPinnedThread = z.infer<typeof PersistedPinSchema>;
export type ArchivedFurnitureItem = z.infer<typeof ArchivedFurnitureItemSchema>;
export type ArchivedRoomTemplate = z.infer<typeof ArchivedRoomTemplateSchema>;

export interface PersistedOfficeData {
  readonly hosts: PersistedDirectHost[];
  readonly pinnedThreads: PersistedPinnedThread[];
  readonly unlockedThreads: PersistedPinnedThread[];
  readonly privateThreads: PersistedPinnedThread[];
  readonly furniture: PlacedFurniture[];
  readonly archivedRooms: ArchivedRoomTemplate[];
  readonly roomSlots: Record<string, number>;
  readonly cubicleSeats: Record<string, string[]>;
}

const EMPTY_STATE: PersistedOfficeData = {
  hosts: [],
  pinnedThreads: [],
  unlockedThreads: [],
  privateThreads: [],
  furniture: [],
  archivedRooms: [],
  roomSlots: {},
  cubicleSeats: {},
};

function parseStateFile(filePath: string): PersistedOfficeData | null {
  try {
    const raw = JSON.parse(fs.readFileSync(filePath, "utf8")) as unknown;
    const parsed = PersistedStateSchema.safeParse(raw);
    if (!parsed.success) return null;
    return {
      hosts: parsed.data.hosts,
      pinnedThreads: parsed.data.pinnedThreads ?? [],
      unlockedThreads: parsed.data.unlockedThreads ?? [],
      privateThreads: parsed.data.privateThreads ?? [],
      furniture: parsed.data.furniture ?? [],
      archivedRooms: parsed.data.archivedRooms ?? [],
      roomSlots: parsed.data.roomSlots ?? {},
      cubicleSeats: parsed.data.cubicleSeats ?? {},
    };
  } catch {
    return null;
  }
}

export class HostStore {
  readonly #filePath: string;
  readonly #backupPath: string;
  #corruptLoadBlocked = false;

  constructor(filePath: string) {
    this.#filePath = filePath;
    this.#backupPath = `${filePath}.bak`;
  }

  load(): PersistedOfficeData {
    if (!fs.existsSync(this.#filePath)) {
      if (fs.existsSync(this.#backupPath)) {
        const recovered = parseStateFile(this.#backupPath);
        if (recovered) {
          process.stderr.write(`[t3-office] Recovered state from backup ${this.#backupPath}\n`);
          return recovered;
        }
      }
      return { ...EMPTY_STATE };
    }

    const primary = parseStateFile(this.#filePath);
    if (primary) {
      this.#corruptLoadBlocked = false;
      return primary;
    }

    const corruptBackup = `${this.#filePath}.corrupt-${Date.now()}.bak`;
    try {
      fs.copyFileSync(this.#filePath, corruptBackup);
      process.stderr.write(
        `[t3-office] Corrupt state file backed up to ${corruptBackup}\n`,
      );
    } catch {
      void 0;
    }

    if (fs.existsSync(this.#backupPath)) {
      const recovered = parseStateFile(this.#backupPath);
      if (recovered) {
        process.stderr.write(
          `[t3-office] Recovered state from ${this.#backupPath} after corrupt primary file\n`,
        );
        this.#corruptLoadBlocked = false;
        return recovered;
      }
    }

    process.stderr.write(
      `[t3-office] Refusing to overwrite corrupt ${this.#filePath} with empty state\n`,
    );
    this.#corruptLoadBlocked = true;
    return { ...EMPTY_STATE };
  }

  save(data: PersistedOfficeData): void {
    if (this.#corruptLoadBlocked) {
      const hasMeaningfulData =
        data.hosts.length > 0 || data.pinnedThreads.length > 0 || data.furniture.length > 0;
      if (!hasMeaningfulData) {
        return;
      }
      this.#corruptLoadBlocked = false;
    }
    const dir = path.dirname(this.#filePath);
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
    if (fs.existsSync(this.#filePath)) {
      try {
        if (parseStateFile(this.#filePath)) {
          fs.copyFileSync(this.#filePath, this.#backupPath);
        }
      } catch {
        void 0;
      }
    }
    const tmp = `${this.#filePath}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(data, null, 2), { mode: 0o600 });
    fs.renameSync(tmp, this.#filePath);
  }
}
