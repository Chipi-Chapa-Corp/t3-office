import fs from "node:fs";
import type { z } from "zod";

export const SAVED_AFTER_MS = 2_000;

interface Saving<T> {
  readonly file: string | null;
  readonly schema: z.ZodType<T, z.ZodTypeDef, unknown>;
  readonly savedAfterMs?: number;
  read(): T;
  onSave?(): void;
}

export class SavedSoon<T> {
  readonly saved: T | null;
  readonly #saving: Saving<T>;
  #timer: ReturnType<typeof setTimeout> | null = null;

  constructor(saving: Saving<T>) {
    const { file, schema } = saving;
    this.#saving = saving;
    this.saved = file && fs.existsSync(file) ? schema.parse(JSON.parse(fs.readFileSync(file, "utf8"))) : null;
  }

  saveSoon(): void {
    this.#timer ??= setTimeout(() => this.save(), this.#saving.savedAfterMs ?? SAVED_AFTER_MS).unref();
  }

  save(): void {
    if (!this.#timer) return;
    clearTimeout(this.#timer);
    this.#timer = null;
    const { file, read, onSave } = this.#saving;
    onSave?.();
    if (!file) return;
    fs.writeFileSync(`${file}.next`, JSON.stringify(read()), { mode: 0o600 });
    fs.renameSync(`${file}.next`, file);
  }
}
