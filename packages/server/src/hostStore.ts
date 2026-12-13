import fs from "node:fs";
import path from "node:path";
import { PlacedFurnitureSchema, type PlacedFurniture } from "@t3-office/protocol";
import { z } from "zod";

const PersistedHostSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  ownerName: z.string().min(1),
  baseUrl: z.string().url(),
  token: z.string().min(1),
  mcpToken: z.string().nullable(),
});

const PersistedPinSchema = z.object({
  hostId: z.string().min(1),
  threadId: z.string().min(1),
});

const PersistedStateSchema = z.object({
  hosts: z.array(PersistedHostSchema),
  pinnedThreads: z.array(PersistedPinSchema).optional(),
  furniture: z.array(PlacedFurnitureSchema).optional(),
});

export type PersistedDirectHost = z.infer<typeof PersistedHostSchema>;
export type PersistedPinnedThread = z.infer<typeof PersistedPinSchema>;

export interface PersistedOfficeData {
  readonly hosts: PersistedDirectHost[];
  readonly pinnedThreads: PersistedPinnedThread[];
  readonly furniture: PlacedFurniture[];
}

export class HostStore {
  readonly #filePath: string;

  constructor(filePath: string) {
    this.#filePath = filePath;
  }

  load(): PersistedOfficeData {
    if (!fs.existsSync(this.#filePath)) {
      return { hosts: [], pinnedThreads: [], furniture: [] };
    }
    try {
      const raw = JSON.parse(fs.readFileSync(this.#filePath, "utf8")) as unknown;
      const parsed = PersistedStateSchema.safeParse(raw);
      if (!parsed.success) {
        return { hosts: [], pinnedThreads: [], furniture: [] };
      }
      return {
        hosts: parsed.data.hosts,
        pinnedThreads: parsed.data.pinnedThreads ?? [],
        furniture: parsed.data.furniture ?? [],
      };
    } catch {
      return { hosts: [], pinnedThreads: [], furniture: [] };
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
