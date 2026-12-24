import fs from "node:fs";
import { LookCodeSchema, encodeLook, lookOfIdentity } from "@t3-office/protocol";
import { z } from "zod";

const SAVE_AFTER_MS = 400;
const LooksSchema = z.record(z.string(), LookCodeSchema);

export class LookBook {
  readonly #file: string | null;
  readonly #looks: Map<string, string>;
  #saving: ReturnType<typeof setTimeout> | null = null;

  constructor(file: string | null) {
    this.#file = file;
    this.#looks = new Map(file && fs.existsSync(file) ? Object.entries(LooksSchema.parse(JSON.parse(fs.readFileSync(file, "utf8")))) : []);
  }

  lookOf(externalUserId: string): string {
    return this.#looks.get(externalUserId) ?? encodeLook(lookOfIdentity(externalUserId));
  }

  remember(externalUserId: string, look: string): void {
    this.#looks.set(externalUserId, look);
    this.#saving ??= setTimeout(() => this.flush(), SAVE_AFTER_MS);
  }

  flush(): void {
    if (!this.#saving) return;
    clearTimeout(this.#saving);
    this.#saving = null;
    if (!this.#file) return;
    fs.writeFileSync(`${this.#file}.next`, JSON.stringify(Object.fromEntries(this.#looks)), { mode: 0o600 });
    fs.renameSync(`${this.#file}.next`, this.#file);
  }
}
