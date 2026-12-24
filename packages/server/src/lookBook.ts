import fs from "node:fs";
import { LookCodeSchema, defaultLook, encodeLook } from "@t3-office/protocol";
import { z } from "zod";

const SAVE_AFTER_MS = 400;
const LookBookSchema = z.object({
  looks: z.record(z.string(), LookCodeSchema),
  noticed: z.array(z.string()),
  undisturbed: z.array(z.string()).default([]),
});

export class LookBook {
  readonly #file: string | null;
  readonly #looks: Map<string, string>;
  readonly #noticed: Set<string>;
  readonly #undisturbed: Set<string>;
  #saving: ReturnType<typeof setTimeout> | null = null;

  constructor(file: string | null) {
    this.#file = file;
    const saved = file && fs.existsSync(file)
      ? LookBookSchema.parse(JSON.parse(fs.readFileSync(file, "utf8")))
      : { looks: {}, noticed: [], undisturbed: [] };
    this.#looks = new Map(Object.entries(saved.looks));
    this.#noticed = new Set(saved.noticed);
    this.#undisturbed = new Set(saved.undisturbed);
  }

  lookOf(externalUserId: string, name: string): string {
    return this.#looks.get(externalUserId) ?? encodeLook(defaultLook(name));
  }

  remember(externalUserId: string, look: string): void {
    this.#looks.set(externalUserId, look);
    this.#save();
  }

  isNewToWardrobe(externalUserId: string): boolean {
    return !this.#looks.has(externalUserId) && !this.#noticed.has(externalUserId);
  }

  noticeWardrobe(externalUserId: string): void {
    this.#noticed.add(externalUserId);
    this.#save();
  }

  isUndisturbed(externalUserId: string): boolean {
    return this.#undisturbed.has(externalUserId);
  }

  setUndisturbed(externalUserId: string, active: boolean): void {
    if (active) this.#undisturbed.add(externalUserId);
    else this.#undisturbed.delete(externalUserId);
    this.#save();
  }

  #save(): void {
    this.#saving ??= setTimeout(() => this.flush(), SAVE_AFTER_MS);
  }

  flush(): void {
    if (!this.#saving) return;
    clearTimeout(this.#saving);
    this.#saving = null;
    if (!this.#file) return;
    fs.writeFileSync(`${this.#file}.next`, JSON.stringify({ looks: Object.fromEntries(this.#looks), noticed: [...this.#noticed], undisturbed: [...this.#undisturbed] }), { mode: 0o600 });
    fs.renameSync(`${this.#file}.next`, this.#file);
  }
}
