import { randomUUID } from "node:crypto";
import fs from "node:fs";
import { LetterSchema, PIGEONHOLES, sealOf } from "@t3-office/protocol";
import { z } from "zod";
export const AWAY_MS = 10 * 60_000;
const SAVE_AFTER_MS = 400;
const MOST_LETTERS = 12;
const PersonSchema = z.object({ name: z.string(), arrivedAt: z.number(), leftAt: z.number(), letters: z.array(LetterSchema) });
export class Mail {
    #file;
    #room;
    #people;
    #owed = new Map();
    #asking = new Set();
    #saving = null;
    constructor(file, room) {
        this.#file = file;
        this.#room = room;
        this.#people = new Map(Object.entries(file && fs.existsSync(file) ? z.record(z.string(), PersonSchema).parse(JSON.parse(fs.readFileSync(file, "utf8"))) : {}));
    }
    arrive(personId, name, now = Date.now()) {
        const known = this.#people.get(personId);
        if (known && now - known.leftAt >= AWAY_MS)
            this.#owed.set(personId, known.letters.find((letter) => letter.kind === "digest")?.since ?? known.leftAt);
        this.#people.set(personId, { name, arrivedAt: now, leftAt: now, letters: known?.letters ?? [] });
        this.#changed(personId);
        this.writeDigests(now);
    }
    leave(personId, now = Date.now()) {
        const person = this.#people.get(personId);
        if (!person)
            return;
        person.leftAt = now;
        this.#owed.delete(personId);
        this.#save();
    }
    writeDigests(now = Date.now()) {
        for (const [personId, since] of this.#owed)
            void this.#writeDigest(personId, since, now);
    }
    post(personId, card, now = Date.now()) {
        const person = this.#people.get(personId);
        if (!person || person.letters.length >= MOST_LETTERS)
            return false;
        person.letters.push({ ...card, kind: "card", id: randomUUID(), at: now });
        this.#changed(personId);
        return true;
    }
    open(personId, id) {
        const letter = this.#people.get(personId)?.letters.find((each) => each.id === id);
        if (letter)
            this.#room.tell(personId, { type: "letter_opened", letter });
        return letter !== undefined;
    }
    throwAway(personId, id) {
        const person = this.#people.get(personId);
        if (!person)
            return;
        person.letters = person.letters.filter((letter) => letter.id !== id);
        this.#changed(personId);
    }
    rack() {
        return [...this.#people]
            .toSorted(([, a], [, b]) => b.arrivedAt - a.arrivedAt)
            .slice(0, PIGEONHOLES)
            .map(([personId, { name, letters }]) => ({ personId, name, isFull: letters.length > 0 }))
            .toSorted((a, b) => a.name.localeCompare(b.name) || a.personId.localeCompare(b.personId));
    }
    envelopesOf(personId) {
        return (this.#people.get(personId)?.letters ?? []).map((letter) => ({ id: letter.id, seal: sealOf(letter) }));
    }
    flush(now = Date.now()) {
        for (const [personId, person] of this.#people)
            if (this.#room.isPresent(personId))
                person.leftAt = now;
        this.#write();
    }
    async #writeDigest(personId, since, now) {
        if (this.#asking.has(personId))
            return;
        this.#asking.add(personId);
        try {
            const news = await this.#room.newsFor(personId, since);
            const person = this.#people.get(personId);
            if (news === "not yet" || !person || !this.#owed.delete(personId))
                return;
            person.letters = person.letters.filter(({ kind }) => kind !== "digest");
            if (news)
                person.letters.unshift({ ...news, kind: "digest", id: randomUUID(), at: now, since });
            this.#changed(personId);
        }
        finally {
            this.#asking.delete(personId);
        }
    }
    #changed(personId) {
        this.#save();
        this.#room.broadcast({ type: "rack_shown", holes: this.rack() });
        this.#room.tell(personId, { type: "your_envelopes", envelopes: this.envelopesOf(personId) });
    }
    #save() {
        this.#saving ??= setTimeout(() => this.#write(), SAVE_AFTER_MS);
    }
    #write() {
        if (this.#saving)
            clearTimeout(this.#saving);
        this.#saving = null;
        if (!this.#file)
            return;
        fs.writeFileSync(`${this.#file}.next`, JSON.stringify(Object.fromEntries(this.#people)), { mode: 0o600 });
        fs.renameSync(`${this.#file}.next`, this.#file);
    }
}
