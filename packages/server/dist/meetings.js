import { findPlacesAround } from "./aroundTable.js";
import { MeetingRoom } from "./meetingRoom.js";
import { askThread, isThreadBusy } from "./threadTurn.js";
export const MAX_ROBOTS = 6;
const INVITE_EVERY_MS = 5_000;
export class Meetings {
    #office;
    #open = new Map();
    #invitedAt = 0;
    constructor(office) {
        this.#office = office;
    }
    convene({ convener, topic, names, tableId }) {
        const table = this.#findTable(tableId);
        const zones = [...new Set(names.map((name) => this.#findRobot(convener, name)))];
        if (zones.length < 2)
            throw new Error("A meeting needs at least two robots.");
        if (zones.length > MAX_ROBOTS)
            throw new Error(`At most ${MAX_ROBOTS} robots fit at one meeting.`);
        const taken = zones.find((zone) => [...this.#open.values()].some((meeting) => !meeting.isOver && meeting.zones.some(({ id }) => id === zone.id)));
        if (taken)
            throw new Error(`${taken.label} is already at another meeting.`);
        const room = new MeetingRoom({
            topic,
            convenerId: convener.id,
            convenerName: convener.name,
            tableId: table.id,
            robots: zones.map(({ id, hostId, targetThreadId, label }) => ({
                hostId: hostId,
                threadId: targetThreadId,
                zoneId: id,
                name: label,
            })),
        }, {
            findPlace: (taken) => {
                const avatars = this.#office.avatars();
                const sitting = avatars.filter(({ sittingOnId }) => sittingOnId === table.id);
                const slots = new Set([...sitting, ...taken].flatMap(({ seatSlot }) => seatSlot ?? []));
                return findPlacesAround(this.#office.layout(), this.#office.furniture(), table, slots, [...avatars, ...taken], 1)[0] ?? null;
            },
            isBusy: ({ hostId, threadId }) => isThreadBusy(this.#office.adapterOf(hostId), threadId),
            ask: ({ hostId, threadId }, text, signal) => askThread(this.#office.adapterOf(hostId), threadId, text, signal),
        }, this.#office.onChange);
        this.#open.set(room.state.id, { room, zones, isOver: false });
        void room.say(convener.name, topic);
        return room.state;
    }
    listFor(person) {
        return [...this.#open.values()].map(({ room, zones }) => zones.every((zone) => this.#mayRead(person, zone)) ? room.state : { ...room.state, topic: "", messages: [], minutes: null });
    }
    say(person, meetingId, text) {
        void this.#join(person, meetingId).room.say(person.name, text);
    }
    async dismiss(person, meetingId, wantsMinutes) {
        const meeting = this.#join(person, meetingId);
        meeting.isOver = true;
        await meeting.room.dismiss();
        const minutes = wantsMinutes ? await meeting.room.writeMinutes() : null;
        this.#open.delete(meetingId);
        this.#office.onChange();
        if (minutes) {
            const { topic, robots } = meeting.room.state;
            for (const { hostId, threadId } of robots) {
                this.#office.attachNote(hostId, threadId, `[T3 Office] Minutes of the meeting about “${topic}”, for information:\n${minutes}`);
            }
        }
        return minutes;
    }
    tick(now = Date.now()) {
        if (now - this.#invitedAt < INVITE_EVERY_MS)
            return;
        this.#invitedAt = now;
        for (const { room, isOver } of this.#open.values())
            if (!isOver)
                void room.inviteBusy();
    }
    #join(person, meetingId) {
        const meeting = this.#open.get(meetingId);
        if (!meeting || meeting.isOver)
            throw new Error("This meeting is over.");
        if (!meeting.zones.every((zone) => this.#office.mayWrite(person, zone))) {
            throw new Error("Only people who may write to every robot at the table can speak here.");
        }
        return meeting;
    }
    #mayRead(person, zone) {
        const room = this.#office.layout().rooms.find(({ id }) => id === zone.roomId);
        return !room?.isPrivate || this.#office.mayWrite(person, zone);
    }
    #findTable(tableId) {
        const tables = this.#office.furniture().filter(({ kind }) => kind === "meeting_table");
        const isFree = ({ id }) => ![...this.#open.values()].some(({ room }) => room.state.tableId === id);
        const table = tables.find((candidate) => isFree(candidate) && (tableId === null || candidate.id === tableId));
        if (!table)
            throw new Error(tables.length === 0 ? "There is no meeting table in the office. Place one first." : "This meeting table is taken.");
        return table;
    }
    #findRobot(convener, name) {
        const wanted = name.trim().toLowerCase();
        const { zones, rooms } = this.#office.layout();
        const robots = zones.filter(({ hostId, targetThreadId, kind, writable }) => hostId && targetThreadId && writable && kind !== "vakhter");
        const isRoom = ({ kind, roomId }, matches) => kind === "main_desk" && rooms.some(({ id, title }) => id === roomId && matches(title.toLowerCase()));
        const exact = robots.filter((zone) => zone.id === name || zone.targetThreadId === name || zone.label.toLowerCase() === wanted || isRoom(zone, (title) => title === wanted));
        const found = exact.length > 0 ? exact : robots.filter((zone) => zone.label.toLowerCase().includes(wanted) || isRoom(zone, (title) => title.includes(wanted)));
        const allowed = found.filter((zone) => this.#office.mayWrite(convener, zone));
        if (allowed.length > 1)
            throw new Error(`Several robots match "${name}": ${allowed.map(({ label }) => label).join(", ")}.`);
        if (!allowed[0])
            throw new Error(found.length > 0 ? `You may not write to "${name}", so you cannot call it to a meeting.` : `No robot in the office matches "${name}".`);
        return allowed[0];
    }
}
