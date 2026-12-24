import { randomUUID } from "node:crypto";
import { findArea, findSpotBeside } from "./besidePerson.js";
export const UNNOTICED_MS = 45_000;
export const VISIT_MS = 180_000;
export const SETTLED_MS = 3_000;
export const ASK_REFRESH_MS = 4_000;
export const QUICK_ANSWER_MS = 45_000;
export const CALL_LASTS_MS = 600_000;
export const AWAY_MS = 60_000;
export const CALL_PAUSE_MS = 300_000;
export const LATER_PAUSE_MS = 1_800_000;
export const MAX_CALLS_PER_PERSON = 3;
const LAST_WORDS_MS = 3_000;
const CALL_ANSWER = "answer";
const FIDGET = 8;
const WALKED_AWAY = 110;
const OUTCOMES = {
    later: "asks you to come back later. Do not call again for at least half an hour",
    no_answer: "did not answer. Go on without the answer if you can, and write the question in your chat",
    not_here: "left the office before answering",
    do_not_disturb: "does not want to be disturbed now",
    no_room: "could not be asked, because your room closed",
    interrupted: "was not reached, because T3 Office restarted. Call again if you still need the answer",
};
function describeOutcome(name, about, outcome) {
    const call = `[T3 Office] You called ${name}: “${about}”.`;
    return outcome.status === "answered" ? `${call} ${name} answered: ${outcome.answer}` : `${call} ${name} ${OUTCOMES[outcome.status]}.`;
}
function pause(ms) {
    return new Promise((resolve) => setTimeout(() => resolve(null), ms).unref());
}
export class RobotCalls {
    #office;
    #calls = new Map();
    #refreshing = new Set();
    #quietUntil = new Map();
    #deliveries = new Set();
    #settled = new Map();
    constructor(office) {
        this.#office = office;
    }
    async notice(hostId, threadId, pendingRequestCount, now = Date.now()) {
        const key = `${hostId}:${threadId}`;
        if (pendingRequestCount === 0) {
            if (this.#calls.delete(key))
                this.#office.onChange();
            return;
        }
        if (!this.#calls.has(key))
            await this.#refresh(hostId, threadId, now);
    }
    async callPerson({ hostId, threadId, person, about, context, choices }, now = Date.now()) {
        const thread = `${hostId}:${threadId}`;
        const quietFor = (this.#quietUntil.get(thread) ?? 0) - now;
        if (quietFor > 0)
            return { status: "too_often", retryInSeconds: Math.ceil(quietFor / 1_000) };
        const avatar = this.#office.avatars().find(({ id }) => id === person.id);
        if (!avatar)
            return { status: "not_here" };
        if (avatar.doNotDisturb)
            return { status: "do_not_disturb" };
        if (!this.#zoneOf({ hostId, threadId }))
            return { status: "no_room" };
        const callers = [...this.#calls.values()].filter(({ caller }) => caller?.personId === person.id);
        if (callers.length >= MAX_CALLS_PER_PERSON)
            return { status: "busy" };
        this.#quietUntil.set(thread, now + CALL_PAUSE_MS);
        const options = choices.map((label) => ({ label, description: "" }));
        const question = { id: CALL_ANSWER, header: "", question: about, options, multiSelect: false, allowCustomAnswer: true };
        const outcome = new Promise((end) => {
            this.#calls.set(`${thread}:call`, {
                caller: { personId: person.id, seenAt: now, end },
                hostId,
                threadId,
                ask: { kind: "call", id: randomUUID(), questions: [question], context },
                since: now,
                refreshedAt: now,
                mayVisit: true,
                visit: null,
            });
        });
        this.#office.onChange();
        const quick = await Promise.race([outcome, pause(QUICK_ANSWER_MS)]);
        if (quick)
            return quick;
        const delivery = outcome
            .then((end) => this.#office.tell(hostId, threadId, describeOutcome(person.name, about, end)))
            .catch((error) => {
            process.stderr.write(`[t3-office:calls] The answer did not reach the agent: ${String(error)}\n`);
        })
            .finally(() => this.#deliveries.delete(delivery));
        this.#deliveries.add(delivery);
        return { status: "waiting" };
    }
    async close() {
        for (const { caller } of this.#calls.values())
            caller?.end({ status: "interrupted" });
        this.#calls.clear();
        await Promise.race([Promise.all(this.#deliveries), pause(LAST_WORDS_MS)]);
    }
    list() {
        const byZone = new Map();
        for (const call of this.#calls.values()) {
            const zoneId = this.#zoneOf(call);
            const person = this.#personOf(call);
            if (zoneId && person && !byZone.get(zoneId)?.visit)
                byZone.set(zoneId, { zoneId, personId: person.id, visit: call.visit });
        }
        return [...byZone.values()];
    }
    asksFor(personId) {
        return this.#callsFor(personId).flatMap((call) => {
            const zoneId = this.#zoneOf(call);
            return zoneId ? [{ zoneId, ask: call.ask }] : [];
        });
    }
    async answer(personId, askId, answers) {
        const call = this.#find(personId, askId);
        if (!call)
            throw new Error("This question is already answered.");
        if (call.ask.kind === "approval")
            throw new Error("Only T3 Code can approve this.");
        if (call.caller) {
            const answer = answers[CALL_ANSWER];
            if (typeof answer !== "string" || !answer.trim())
                throw new Error("The answer is empty.");
            this.#end(call, { status: "answered", answer });
            this.#office.onChange();
            return;
        }
        await this.#office.answerAsk(call.hostId, call.threadId, askId, answers);
        this.#calls.delete(`${call.hostId}:${call.threadId}`);
        this.#office.onChange();
    }
    sendBack(personId, askId) {
        const call = this.#find(personId, askId);
        if (!call)
            return;
        if (call.caller) {
            this.#quietUntil.set(`${call.hostId}:${call.threadId}`, Date.now() + LATER_PAUSE_MS);
            this.#end(call, { status: "later" });
        }
        call.mayVisit = false;
        call.visit = null;
        this.#office.onChange();
    }
    tick(now = Date.now()) {
        if (this.#calls.size === 0)
            return;
        let hasChanged = false;
        for (const [key, call] of this.#calls) {
            const outcome = call.caller && this.#findEnd(call, call.caller, now);
            if (outcome) {
                this.#end(call, outcome);
                hasChanged = true;
            }
            else if (!this.#zoneOf(call))
                this.#calls.delete(key);
        }
        for (const { caller, hostId, threadId, refreshedAt } of this.#calls.values()) {
            if (!caller && now - refreshedAt >= ASK_REFRESH_MS)
                void this.#refresh(hostId, threadId, now).catch(() => { });
        }
        const callers = new Map(this.#office.avatars().map((person) => [person, this.#callsFor(person.id)]));
        for (const [person, calls] of callers) {
            if (calls.length > 0 && this.#plan(person, calls, now))
                hasChanged = true;
        }
        if (hasChanged)
            this.#office.onChange();
    }
    #plan(person, calls, now) {
        const hasSettled = this.#hasSettled(person, now);
        const visiting = calls.find(({ visit }) => visit !== null);
        if (visiting?.visit) {
            const { x, y, since } = visiting.visit;
            const isOver = now - since >= VISIT_MS;
            if (isOver && visiting.caller) {
                this.#end(visiting, { status: "no_answer" });
                return true;
            }
            if (isOver || !this.#welcomes(person)) {
                visiting.visit = null;
                visiting.mayVisit = !isOver;
                return true;
            }
            if (!hasSettled || Math.hypot(person.x - x, person.y - y) < WALKED_AWAY)
                return false;
            const spot = this.#spotBeside(person);
            visiting.visit = spot && { ...spot, since };
            return true;
        }
        if (!hasSettled || !this.#welcomes(person))
            return false;
        const next = calls.find((call) => call.mayVisit && (call.caller !== null || now - call.since >= UNNOTICED_MS));
        if (!next || this.#zoneOf(next) === person.activeZoneId)
            return false;
        const spot = this.#spotBeside(person);
        if (!spot)
            return false;
        next.visit = { ...spot, since: now };
        return true;
    }
    #welcomes(person) {
        return !person.doNotDisturb && !this.#office.isRiding(person) && findArea(this.#office.layout(), person) !== null;
    }
    #spotBeside(person) {
        const standing = { x: person.x, y: person.y, angle: this.#office.angleOf(person) };
        const others = this.#office.avatars().filter(({ id }) => id !== person.id);
        return findSpotBeside(this.#office.layout(), this.#office.furniture(), standing, others);
    }
    #hasSettled({ id, x, y }, now) {
        const settled = this.#settled.get(id);
        if (settled && Math.hypot(settled.x - x, settled.y - y) < FIDGET)
            return now - settled.at >= SETTLED_MS;
        this.#settled.set(id, { x, y, at: now });
        return false;
    }
    #personOf({ caller, hostId }) {
        if (!caller)
            return this.#office.ownerOf(hostId);
        return this.#office.avatars().find(({ id }) => id === caller.personId) ?? null;
    }
    #findEnd(call, caller, now) {
        const person = this.#personOf(call);
        if (person)
            caller.seenAt = now;
        if (person?.doNotDisturb)
            return { status: "do_not_disturb" };
        if (now - caller.seenAt >= AWAY_MS)
            return { status: "not_here" };
        if (!this.#zoneOf(call))
            return { status: "no_room" };
        return now - call.since >= CALL_LASTS_MS ? { status: "no_answer" } : null;
    }
    #end(call, outcome) {
        call.caller?.end(outcome);
        this.#calls.delete(`${call.hostId}:${call.threadId}:call`);
    }
    #callsFor(personId) {
        return [...this.#calls.values()]
            .filter((call) => this.#personOf(call)?.id === personId)
            .sort((a, b) => a.since - b.since);
    }
    #find(personId, askId) {
        return this.#callsFor(personId).find(({ ask }) => ask.id === askId);
    }
    #zoneOf({ hostId, threadId }) {
        const zone = this.#office.layout().zones.find((candidate) => candidate.hostId === hostId && candidate.targetThreadId === threadId);
        return zone?.id ?? null;
    }
    async #refresh(hostId, threadId, now) {
        const key = `${hostId}:${threadId}`;
        if (this.#refreshing.has(key))
            return;
        this.#refreshing.add(key);
        try {
            const [ask] = await this.#office.listAsks(hostId, threadId);
            const known = this.#calls.get(key);
            if (ask && known?.ask.id === ask.id) {
                known.refreshedAt = now;
                return;
            }
            if (ask)
                this.#calls.set(key, { caller: null, hostId, threadId, ask, since: now, refreshedAt: now, mayVisit: true, visit: null });
            else
                this.#calls.delete(key);
            if (ask || known)
                this.#office.onChange();
        }
        finally {
            this.#refreshing.delete(key);
        }
    }
}
