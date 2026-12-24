import fs from "node:fs";
import path from "node:path";
import { z } from "zod";

const ThreadIdByHostIdSchema = z.record(z.string(), z.string());

export class VakhterThreads {
  readonly #file: string | null;
  readonly #threadIdByHostId: Map<string, string>;

  constructor(file: string | null) {
    this.#file = file;
    this.#threadIdByHostId = new Map(Object.entries(this.#load()));
  }

  get(hostId: string): string | undefined {
    return this.#threadIdByHostId.get(hostId);
  }

  has(hostId: string): boolean {
    return this.#threadIdByHostId.has(hostId);
  }

  entries(): IterableIterator<[string, string]> {
    return this.#threadIdByHostId.entries();
  }

  set(hostId: string, threadId: string): void {
    this.#threadIdByHostId.set(hostId, threadId);
    this.#save();
  }

  delete(hostId: string): void {
    this.#threadIdByHostId.delete(hostId);
    this.#save();
  }

  #load(): z.infer<typeof ThreadIdByHostIdSchema> {
    if (!this.#file || !fs.existsSync(this.#file)) return {};
    try {
      return ThreadIdByHostIdSchema.parse(JSON.parse(fs.readFileSync(this.#file, "utf8")));
    } catch (err) {
      process.stderr.write(`[t3-office:vakhter] Ignoring unreadable thread bindings: ${String(err)}\n`);
      return {};
    }
  }

  #save(): void {
    if (!this.#file) return;
    fs.mkdirSync(path.dirname(this.#file), { recursive: true });
    fs.writeFileSync(`${this.#file}.tmp`, JSON.stringify(Object.fromEntries(this.#threadIdByHostId)), "utf8");
    fs.renameSync(`${this.#file}.tmp`, this.#file);
  }
}
