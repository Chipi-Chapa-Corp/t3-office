import { LookCodeSchema, defaultLook, encodeLook } from "@t3-office/protocol";
import { z } from "zod";
import { SavedSoon } from "./savedSoon.ts";

const SAVE_AFTER_MS = 400;
const LookBookSchema = z.object({
  looks: z.record(z.string(), LookCodeSchema),
  noticed: z.array(z.string()),
  undisturbed: z.array(z.string()).default([]),
});

export class LookBook {
  readonly #file: SavedSoon<z.infer<typeof LookBookSchema>>;
  readonly #looks: Map<string, string>;
  readonly #noticed: Set<string>;
  readonly #undisturbed: Set<string>;

  constructor(file: string | null) {
    this.#file = new SavedSoon({
      file,
      schema: LookBookSchema,
      savedAfterMs: SAVE_AFTER_MS,
      read: () => ({ looks: Object.fromEntries(this.#looks), noticed: [...this.#noticed], undisturbed: [...this.#undisturbed] }),
    });
    const saved = this.#file.saved ?? { looks: {}, noticed: [], undisturbed: [] };
    this.#looks = new Map(Object.entries(saved.looks));
    this.#noticed = new Set(saved.noticed);
    this.#undisturbed = new Set(saved.undisturbed);
  }

  lookOf(externalUserId: string, name: string): string {
    return this.#looks.get(externalUserId) ?? encodeLook(defaultLook(name));
  }

  remember(externalUserId: string, look: string): void {
    this.#looks.set(externalUserId, look);
    this.#file.saveSoon();
  }

  isNewToWardrobe(externalUserId: string): boolean {
    return !this.#looks.has(externalUserId) && !this.#noticed.has(externalUserId);
  }

  noticeWardrobe(externalUserId: string): void {
    this.#noticed.add(externalUserId);
    this.#file.saveSoon();
  }

  isUndisturbed(externalUserId: string): boolean {
    return this.#undisturbed.has(externalUserId);
  }

  setUndisturbed(externalUserId: string, active: boolean): void {
    if (active) this.#undisturbed.add(externalUserId);
    else this.#undisturbed.delete(externalUserId);
    this.#file.saveSoon();
  }

  flush(): void {
    this.#file.save();
  }
}
