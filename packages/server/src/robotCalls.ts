import type { Ask, AskAnswers, AvatarState, OfficeLayout, PlacedFurniture, RobotCall, RobotVisit, ZoneAsk } from "@t3-office/protocol";
import { type Standing, findArea, findSpotBeside } from "./besidePerson.ts";

export const UNNOTICED_MS = 45_000;
export const VISIT_MS = 180_000;
export const SETTLED_MS = 3_000;
export const ASK_REFRESH_MS = 4_000;
const FIDGET = 8;
const WALKED_AWAY = 110;

interface Call {
  readonly hostId: string;
  readonly threadId: string;
  readonly ask: Ask;
  readonly since: number;
  refreshedAt: number;
  mayVisit: boolean;
  visit: RobotVisit | null;
}

export interface RobotCallsOffice {
  layout(): OfficeLayout;
  furniture(): readonly PlacedFurniture[];
  avatars(): readonly AvatarState[];
  ownerOf(hostId: string): AvatarState | null;
  angleOf(avatar: AvatarState): number;
  listAsks(hostId: string, threadId: string): Promise<readonly Ask[]>;
  answerAsk(hostId: string, threadId: string, askId: string, answers: AskAnswers): Promise<void>;
  onChange(): void;
}

export class RobotCalls {
  readonly #office: RobotCallsOffice;
  readonly #calls = new Map<string, Call>();
  readonly #refreshing = new Set<string>();
  readonly #settled = new Map<string, { readonly x: number; readonly y: number; readonly at: number }>();

  constructor(office: RobotCallsOffice) {
    this.#office = office;
  }

  async notice(hostId: string, threadId: string, pendingRequestCount: number, now = Date.now()): Promise<void> {
    const key = `${hostId}:${threadId}`;
    if (pendingRequestCount === 0) {
      if (this.#calls.delete(key)) this.#office.onChange();
      return;
    }
    if (!this.#calls.has(key)) await this.#refresh(hostId, threadId, now);
  }

  list(): RobotCall[] {
    return [...this.#calls.values()].flatMap((call) => {
      const zoneId = this.#zoneOf(call);
      const person = this.#office.ownerOf(call.hostId);
      return zoneId && person ? [{ zoneId, personId: person.id, visit: call.visit }] : [];
    });
  }

  asksFor(personId: string): ZoneAsk[] {
    return this.#callsFor(personId).flatMap((call) => {
      const zoneId = this.#zoneOf(call);
      return zoneId ? [{ zoneId, ask: call.ask }] : [];
    });
  }

  async answer(personId: string, askId: string, answers: AskAnswers): Promise<void> {
    const call = this.#find(personId, askId);
    if (!call) throw new Error("This question is already answered.");
    if (call.ask.kind === "approval") throw new Error("Only T3 Code can approve this.");
    await this.#office.answerAsk(call.hostId, call.threadId, askId, answers);
    this.#calls.delete(`${call.hostId}:${call.threadId}`);
    this.#office.onChange();
  }

  sendBack(personId: string, askId: string): void {
    const call = this.#find(personId, askId);
    if (!call) return;
    call.mayVisit = false;
    call.visit = null;
    this.#office.onChange();
  }

  tick(now = Date.now()): void {
    if (this.#calls.size === 0) return;
    for (const [key, call] of this.#calls) {
      if (!this.#zoneOf(call)) this.#calls.delete(key);
    }
    for (const { hostId, threadId, refreshedAt } of this.#calls.values()) {
      if (now - refreshedAt >= ASK_REFRESH_MS) void this.#refresh(hostId, threadId, now).catch(() => {});
    }
    const callers = new Map(this.#office.avatars().map((person) => [person, this.#callsFor(person.id)]));
    let hasChanged = false;
    for (const [person, calls] of callers) {
      if (calls.length > 0 && this.#plan(person, calls, now)) hasChanged = true;
    }
    if (hasChanged) this.#office.onChange();
  }

  #plan(person: AvatarState, calls: readonly Call[], now: number): boolean {
    const hasSettled = this.#hasSettled(person, now);
    const visiting = calls.find(({ visit }) => visit !== null);
    if (visiting?.visit) {
      const { x, y, since } = visiting.visit;
      const isOver = now - since >= VISIT_MS;
      if (isOver || !this.#welcomes(person)) {
        visiting.visit = null;
        visiting.mayVisit = !isOver;
        return true;
      }
      if (!hasSettled || Math.hypot(person.x - x, person.y - y) < WALKED_AWAY) return false;
      const spot = this.#spotBeside(person);
      visiting.visit = spot && { ...spot, since };
      return true;
    }
    if (!hasSettled || !this.#welcomes(person)) return false;
    const next = calls.find((call) => call.mayVisit && now - call.since >= UNNOTICED_MS);
    if (!next || this.#zoneOf(next) === person.activeZoneId) return false;
    const spot = this.#spotBeside(person);
    if (!spot) return false;
    next.visit = { ...spot, since: now };
    return true;
  }

  #welcomes(person: AvatarState): boolean {
    return !person.doNotDisturb && person.vehicle === null && findArea(this.#office.layout(), person) !== null;
  }

  #spotBeside(person: AvatarState) {
    const standing: Standing = { x: person.x, y: person.y, angle: this.#office.angleOf(person) };
    const others = this.#office.avatars().filter(({ id }) => id !== person.id);
    return findSpotBeside(this.#office.layout(), this.#office.furniture(), standing, others);
  }

  #hasSettled({ id, x, y }: AvatarState, now: number): boolean {
    const settled = this.#settled.get(id);
    if (settled && Math.hypot(settled.x - x, settled.y - y) < FIDGET) return now - settled.at >= SETTLED_MS;
    this.#settled.set(id, { x, y, at: now });
    return false;
  }

  #callsFor(personId: string): Call[] {
    return [...this.#calls.values()]
      .filter(({ hostId }) => this.#office.ownerOf(hostId)?.id === personId)
      .sort((a, b) => a.since - b.since);
  }

  #find(personId: string, askId: string): Call | undefined {
    return this.#callsFor(personId).find(({ ask }) => ask.id === askId);
  }

  #zoneOf({ hostId, threadId }: Call): string | null {
    const zone = this.#office.layout().zones.find((candidate) => candidate.hostId === hostId && candidate.targetThreadId === threadId);
    return zone?.id ?? null;
  }

  async #refresh(hostId: string, threadId: string, now: number): Promise<void> {
    const key = `${hostId}:${threadId}`;
    if (this.#refreshing.has(key)) return;
    this.#refreshing.add(key);
    try {
      const [ask] = await this.#office.listAsks(hostId, threadId);
      const known = this.#calls.get(key);
      if (ask && known?.ask.id === ask.id) {
        known.refreshedAt = now;
        return;
      }
      if (ask) this.#calls.set(key, { hostId, threadId, ask, since: now, refreshedAt: now, mayVisit: true, visit: null });
      else this.#calls.delete(key);
      if (ask || known) this.#office.onChange();
    } finally {
      this.#refreshing.delete(key);
    }
  }
}
