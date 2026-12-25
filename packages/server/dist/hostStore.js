import fs from "node:fs";
import path from "node:path";
import { FurnitureKindSchema, PlacedFurnitureSchema } from "@t3-office/protocol";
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
    pinnedThreads: z.array(PersistedPinSchema).default([]),
    unlockedThreads: z.array(PersistedPinSchema).default([]),
    privateThreads: z.array(PersistedPinSchema).default([]),
    furniture: z.array(PlacedFurnitureSchema).default([]),
    archivedRooms: z.array(ArchivedRoomTemplateSchema).default([]),
    roomSlots: z.record(z.string(), z.number().int().nonnegative()).default({}),
    cubicleSeats: z.record(z.string(), z.array(z.string())).default({}),
});
function parseStateFile(filePath) {
    try {
        const raw = JSON.parse(fs.readFileSync(filePath, "utf8"));
        return PersistedStateSchema.parse(raw);
    }
    catch {
        return null;
    }
}
export class HostStore {
    #filePath;
    #backupPath;
    #corruptLoadBlocked = false;
    constructor(filePath) {
        this.#filePath = filePath;
        this.#backupPath = `${filePath}.bak`;
    }
    load() {
        const primary = parseStateFile(this.#filePath);
        if (primary) {
            this.#corruptLoadBlocked = false;
            return primary;
        }
        const isCorrupt = fs.existsSync(this.#filePath);
        if (isCorrupt) {
            const corruptBackup = `${this.#filePath}.corrupt-${Date.now()}.bak`;
            try {
                fs.copyFileSync(this.#filePath, corruptBackup);
                process.stderr.write(`[t3-office] Corrupt state file backed up to ${corruptBackup}\n`);
            }
            catch {
                void 0;
            }
        }
        const recovered = parseStateFile(this.#backupPath);
        if (recovered) {
            process.stderr.write(isCorrupt
                ? `[t3-office] Recovered state from ${this.#backupPath} after corrupt primary file\n`
                : `[t3-office] Recovered state from backup ${this.#backupPath}\n`);
            this.#corruptLoadBlocked = false;
            return recovered;
        }
        if (isCorrupt) {
            process.stderr.write(`[t3-office] Refusing to overwrite corrupt ${this.#filePath} with empty state\n`);
            this.#corruptLoadBlocked = true;
        }
        return PersistedStateSchema.parse({ hosts: [] });
    }
    save(data) {
        if (this.#corruptLoadBlocked) {
            const hasMeaningfulData = data.hosts.length > 0 || data.pinnedThreads.length > 0 || data.furniture.length > 0;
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
            }
            catch {
                void 0;
            }
        }
        const tmp = `${this.#filePath}.tmp`;
        fs.writeFileSync(tmp, JSON.stringify(data, null, 2), { mode: 0o600 });
        fs.renameSync(tmp, this.#filePath);
    }
}
