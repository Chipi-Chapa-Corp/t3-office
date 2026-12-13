import fs from "node:fs";
import path from "node:path";
import { z } from "zod";

const PersistedHostSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  ownerName: z.string().min(1),
  baseUrl: z.string().url(),
  token: z.string().min(1),
  mcpToken: z.string().nullable(),
});

const PersistedStateSchema = z.object({
  hosts: z.array(PersistedHostSchema),
});

export type PersistedDirectHost = z.infer<typeof PersistedHostSchema>;

export class HostStore {
  readonly #filePath: string;

  constructor(filePath: string) {
    this.#filePath = filePath;
  }

  load(): PersistedDirectHost[] {
    if (!fs.existsSync(this.#filePath)) {
      return [];
    }
    try {
      const raw = JSON.parse(fs.readFileSync(this.#filePath, "utf8")) as unknown;
      const parsed = PersistedStateSchema.safeParse(raw);
      return parsed.success ? parsed.data.hosts : [];
    } catch {
      return [];
    }
  }

  save(hosts: readonly PersistedDirectHost[]): void {
    const dir = path.dirname(this.#filePath);
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
    const tmp = `${this.#filePath}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify({ hosts }, null, 2), { mode: 0o600 });
    fs.renameSync(tmp, this.#filePath);
  }
}
