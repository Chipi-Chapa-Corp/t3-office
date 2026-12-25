import fs from "node:fs";
export const SAVED_AFTER_MS = 2_000;
export class SavedSoon {
    saved;
    #saving;
    #timer = null;
    constructor(saving) {
        const { file, schema } = saving;
        this.#saving = saving;
        this.saved = file && fs.existsSync(file) ? schema.parse(JSON.parse(fs.readFileSync(file, "utf8"))) : null;
    }
    saveSoon() {
        this.#timer ??= setTimeout(() => this.save(), this.#saving.savedAfterMs ?? SAVED_AFTER_MS).unref();
    }
    save() {
        if (!this.#timer)
            return;
        clearTimeout(this.#timer);
        this.#timer = null;
        const { file, read, onSave } = this.#saving;
        onSave?.();
        if (!file)
            return;
        fs.writeFileSync(`${file}.next`, JSON.stringify(read()), { mode: 0o600 });
        fs.renameSync(`${file}.next`, file);
    }
}
