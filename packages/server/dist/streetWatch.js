export const ASKS_EVERY_MS = 1_000;
export const ANSWERS_WITHIN_MS = 500;
const FRESH_MS = 2_000;
export class StreetWatch {
    #watchers;
    #present = [];
    #asked = null;
    #silent = 0;
    #latest = null;
    #timer;
    constructor(watchers) {
        this.#watchers = watchers;
    }
    join(socketId) {
        if (this.#present.includes(socketId))
            return;
        this.#present.push(socketId);
        if (this.#latest)
            this.#watchers.tell(socketId, this.#latest);
        if (this.#asked === null)
            this.#ask();
    }
    leave(socketId) {
        const place = this.#present.indexOf(socketId);
        if (place >= 0)
            this.#present.splice(place, 1);
        if (this.#asked === socketId)
            this.#ask();
    }
    wake() {
        if (this.#asked === null)
            this.#ask();
    }
    hear(socketId, report) {
        if (socketId !== this.#asked || Math.abs(Date.now() - report.time * 1000) > FRESH_MS)
            return false;
        this.#silent = 0;
        this.#latest = report;
        for (const other of this.#present)
            if (other !== socketId)
                this.#watchers.tell(other, report);
        this.#askIn(ASKS_EVERY_MS);
        return true;
    }
    stop() {
        clearTimeout(this.#timer);
    }
    #askIn(ms) {
        clearTimeout(this.#timer);
        this.#asked = null;
        this.#timer = setTimeout(() => this.#ask(), ms);
    }
    #ask() {
        clearTimeout(this.#timer);
        this.#asked = null;
        const longest = this.#present[0];
        if (longest === undefined || (this.#present.length === 1 && !this.#watchers.isAloneWorthAsking()))
            return;
        this.#asked = longest;
        this.#watchers.ask(longest);
        this.#timer = setTimeout(() => this.#passOver(longest), ANSWERS_WITHIN_MS);
    }
    #passOver(socketId) {
        this.#present.push(...this.#present.splice(this.#present.indexOf(socketId), 1));
        this.#silent += 1;
        if (this.#silent % this.#present.length === 0)
            this.#askIn(ASKS_EVERY_MS);
        else
            this.#ask();
    }
}
