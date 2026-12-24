import type { AvatarState, Meeting, OfficeLayout, OfficeZone, PlacedFurniture } from "@t3-office/protocol";
import type { T3HostAdapter } from "@t3-office/t3-bridge";
import type { Person } from "./launchPermissions.ts";
import { findPlacesAround } from "./aroundTable.ts";
import { MeetingRoom } from "./meetingRoom.ts";
import { askThread, isThreadBusy } from "./threadTurn.ts";

export const MAX_ROBOTS = 6;
const INVITE_EVERY_MS = 5_000;

export interface MeetingsOffice {
  layout(): OfficeLayout;
  furniture(): readonly PlacedFurniture[];
  avatars(): readonly AvatarState[];
  adapterOf(hostId: string): T3HostAdapter;
  mayWrite(person: Person, zone: OfficeZone): boolean;
  attachNote(hostId: string, threadId: string, note: string): void;
  onChange(): void;
}

export interface MeetingCall {
  readonly convener: Person;
  readonly topic: string;
  readonly names: readonly string[];
  readonly tableId: string | null;
}

interface OpenMeeting {
  readonly room: MeetingRoom;
  readonly zones: readonly OfficeZone[];
  isOver: boolean;
}

export class Meetings {
  readonly #office: MeetingsOffice;
  readonly #open = new Map<string, OpenMeeting>();
  #invitedAt = 0;

  constructor(office: MeetingsOffice) {
    this.#office = office;
  }

  convene({ convener, topic, names, tableId }: MeetingCall): Meeting {
    const table = this.#findTable(tableId);
    const zones = [...new Set(names.map((name) => this.#findRobot(convener, name)))];
    if (zones.length < 2) throw new Error("A meeting needs at least two robots.");
    if (zones.length > MAX_ROBOTS) throw new Error(`At most ${MAX_ROBOTS} robots fit at one meeting.`);
    const taken = zones.find((zone) => [...this.#open.values()].some((meeting) => !meeting.isOver && meeting.zones.some(({ id }) => id === zone.id)));
    if (taken) throw new Error(`${taken.label} is already at another meeting.`);

    const room = new MeetingRoom(
      {
        topic,
        convenerId: convener.id,
        convenerName: convener.name,
        tableId: table.id,
        robots: zones.map(({ id, hostId, targetThreadId, label }) => ({
          hostId: hostId!,
          threadId: targetThreadId!,
          zoneId: id,
          name: label,
        })),
      },
      {
        findPlace: (taken) => {
          const avatars = this.#office.avatars();
          const sitting = avatars.filter(({ sittingOnId }) => sittingOnId === table.id);
          const slots = new Set([...sitting, ...taken].flatMap(({ seatSlot }) => seatSlot ?? []));
          return findPlacesAround(this.#office.layout(), this.#office.furniture(), table, slots, [...avatars, ...taken], 1)[0] ?? null;
        },
        isBusy: ({ hostId, threadId }) => isThreadBusy(this.#office.adapterOf(hostId), threadId),
        ask: ({ hostId, threadId }, text, signal) => askThread(this.#office.adapterOf(hostId), threadId, text, signal),
      },
      this.#office.onChange,
    );
    this.#open.set(room.state.id, { room, zones, isOver: false });
    void room.say(convener.name, topic);
    return room.state;
  }

  listFor(person: Person): Meeting[] {
    return [...this.#open.values()].map(({ room, zones }) =>
      zones.every((zone) => this.#mayRead(person, zone)) ? room.state : { ...room.state, topic: "", messages: [], minutes: null },
    );
  }

  say(person: Person, meetingId: string, text: string): void {
    void this.#join(person, meetingId).room.say(person.name, text);
  }

  async dismiss(person: Person, meetingId: string, wantsMinutes: boolean): Promise<string | null> {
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

  tick(now = Date.now()): void {
    if (now - this.#invitedAt < INVITE_EVERY_MS) return;
    this.#invitedAt = now;
    for (const { room, isOver } of this.#open.values()) if (!isOver) void room.inviteBusy();
  }

  #join(person: Person, meetingId: string): OpenMeeting {
    const meeting = this.#open.get(meetingId);
    if (!meeting || meeting.isOver) throw new Error("This meeting is over.");
    if (!meeting.zones.every((zone) => this.#office.mayWrite(person, zone))) {
      throw new Error("Only people who may write to every robot at the table can speak here.");
    }
    return meeting;
  }

  #mayRead(person: Person, zone: OfficeZone): boolean {
    const room = this.#office.layout().rooms.find(({ id }) => id === zone.roomId);
    return !room?.isPrivate || this.#office.mayWrite(person, zone);
  }

  #findTable(tableId: string | null): PlacedFurniture {
    const tables = this.#office.furniture().filter(({ kind }) => kind === "meeting_table");
    const isFree = ({ id }: PlacedFurniture) => ![...this.#open.values()].some(({ room }) => room.state.tableId === id);
    const table = tables.find((candidate) => isFree(candidate) && (tableId === null || candidate.id === tableId));
    if (!table) throw new Error(tables.length === 0 ? "There is no meeting table in the office. Place one first." : "This meeting table is taken.");
    return table;
  }

  #findRobot(convener: Person, name: string): OfficeZone {
    const wanted = name.trim().toLowerCase();
    const { zones, rooms } = this.#office.layout();
    const robots = zones.filter(({ hostId, targetThreadId, kind, writable }) => hostId && targetThreadId && writable && kind !== "vakhter");
    const isRoom = ({ kind, roomId }: OfficeZone, matches: (title: string) => boolean) =>
      kind === "main_desk" && rooms.some(({ id, title }) => id === roomId && matches(title.toLowerCase()));
    const exact = robots.filter((zone) => zone.id === name || zone.targetThreadId === name || zone.label.toLowerCase() === wanted || isRoom(zone, (title) => title === wanted));
    const found = exact.length > 0 ? exact : robots.filter((zone) => zone.label.toLowerCase().includes(wanted) || isRoom(zone, (title) => title.includes(wanted)));
    const allowed = found.filter((zone) => this.#office.mayWrite(convener, zone));
    if (allowed.length > 1) throw new Error(`Several robots match "${name}": ${allowed.map(({ label }) => label).join(", ")}.`);
    if (!allowed[0]) throw new Error(found.length > 0 ? `You may not write to "${name}", so you cannot call it to a meeting.` : `No robot in the office matches "${name}".`);
    return allowed[0];
  }
}
