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
    #file;
    #looks;
    #noticed;
    #undisturbed;
    #saving = null;
    constructor(file) {
        this.#file = file;
        const saved = file && fs.existsSync(file)
            ? LookBookSchema.parse(JSON.parse(fs.readFileSync(file, "utf8")))
            : { looks: {}, noticed: [], undisturbed: [] };
        this.#looks = new Map(Object.entries(saved.looks));
        this.#noticed = new Set(saved.noticed);
        this.#undisturbed = new Set(saved.undisturbed);
    }
    lookOf(externalUserId, name) {
        return this.#looks.get(externalUserId) ?? encodeLook(defaultLook(name));
    }
    remember(externalUserId, look) {
        this.#looks.set(externalUserId, look);
        this.#save();
    }
    isNewToWardrobe(externalUserId) {
        return !this.#looks.has(externalUserId) && !this.#noticed.has(externalUserId);
    }
    noticeWardrobe(externalUserId) {
        this.#noticed.add(externalUserId);
        this.#save();
    }
    isUndisturbed(externalUserId) {
        return this.#undisturbed.has(externalUserId);
    }
    setUndisturbed(externalUserId, active) {
        if (active)
            this.#undisturbed.add(externalUserId);
        else
            this.#undisturbed.delete(externalUserId);
        this.#save();
    }
    #save() {
        this.#saving ??= setTimeout(() => this.flush(), SAVE_AFTER_MS);
    }
    flush() {
        if (!this.#saving)
            return;
        clearTimeout(this.#saving);
        this.#saving = null;
        if (!this.#file)
            return;
        fs.writeFileSync(`${this.#file}.next`, JSON.stringify({ looks: Object.fromEntries(this.#looks), noticed: [...this.#noticed], undisturbed: [...this.#undisturbed] }), { mode: 0o600 });
        fs.renameSync(`${this.#file}.next`, this.#file);
    }
}
