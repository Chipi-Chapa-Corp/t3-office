import { randomOf } from "@t3-office/protocol";
import { smooth } from "./form.ts";

export interface Stander {
  readonly id: string;
  readonly x: number;
  readonly z: number;
  readonly isFree: boolean;
  readonly voice: number;
}

export interface Attending {
  readonly yaw: number;
  readonly to: string;
  readonly nod: number;
}

interface Member {
  at: Stander;
  stillFor: number;
  talkedAgo: number;
  readonly beside: Set<Member>;
}

const SETTLES_AFTER = 1.5;
const STAYS_WITHIN = 0.06;
const TALKING_DISTANCE = { joins: 1.9, leaves: 2.3 } as const;
const HEARS_WITHIN = 3.2;
const SURROUNDED = 0.35;
const KEEPS_THE_FLOOR = 1.4;
const WELCOMED_FOR = 2;
const GLANCES = { shortest: 2.6, spread: 2.4 } as const;
const NODS = { every: 4.6, share: 0.55, lasts: 1.05, dips: 2, deep: 0.13 } as const;

const between = (a: Stander, b: Stander) => Math.hypot(a.x - b.x, a.z - b.z);

function glanceAt(id: string, others: readonly Member[], seconds: number): Member {
  const person = randomOf(id);
  const lasts = GLANCES.shortest + person() * GLANCES.spread;
  const turn = Math.floor(seconds / lasts + person());
  return others[Math.floor(randomOf(`${id} ${turn}`)() * others.length)]!;
}

function nodAt(id: string, seconds: number): number {
  const time = seconds / NODS.every + randomOf(id)();
  const turn = Math.floor(time);
  const since = (time - turn) * NODS.every;
  if (since > NODS.lasts || randomOf(`${id} nods ${turn}`)() > NODS.share) return 0;
  const share = since / NODS.lasts;
  return NODS.deep * Math.sin(share * NODS.dips * Math.PI) ** 2 * (1 - smooth(0.4, 1, share) * 0.5);
}

function middleOf(others: readonly Member[]): { readonly x: number; readonly z: number } {
  const sum = (axis: "x" | "z") => others.reduce((total, { at }) => total + at[axis], 0) / others.length;
  return { x: sum("x"), z: sum("z") };
}

function isSettled({ stillFor }: Member): boolean {
  return stillFor >= SETTLES_AFTER;
}

export class Circles {
  readonly #members = new Map<string, Member>();
  #seconds = 0;

  step(people: readonly Stander[], seconds: number, dt: number): void {
    this.#seconds = seconds;
    const present = new Set(people.map(({ id }) => id));
    for (const [id, member] of this.#members) if (!present.has(id)) this.#leave(member);
    for (const at of people) this.#follow(at, dt);
    const settled = [...this.#members.values()].filter(isSettled);
    settled.forEach((a, i) => {
      for (const b of settled.slice(i + 1)) {
        const isTogether = between(a.at, b.at) < (a.beside.has(b) ? TALKING_DISTANCE.leaves : TALKING_DISTANCE.joins);
        for (const [one, other] of [[a, b], [b, a]] as const) {
          if (isTogether) one.beside.add(other);
          else one.beside.delete(other);
        }
      }
    });
  }

  attendingOf(id: string): Attending | null {
    const self = this.#members.get(id);
    const others = self ? this.#circleOf(self) : [];
    if (!self || others.length === 0) return null;
    const middle = middleOf(others);
    const nearest = others.reduce((best, other) => (between(other.at, self.at) < between(best.at, self.at) ? other : best));
    const { x, z } = Math.hypot(middle.x - self.at.x, middle.z - self.at.z) > SURROUNDED ? middle : nearest.at;
    const speaker = others.filter(({ talkedAgo }) => talkedAgo < KEEPS_THE_FLOOR).sort((a, b) => a.talkedAgo - b.talkedAgo)[0];
    const newcomer = others.filter(({ stillFor }) => stillFor < SETTLES_AFTER + WELCOMED_FOR).sort((a, b) => a.stillFor - b.stillFor)[0];
    return {
      yaw: Math.atan2(x - self.at.x, z - self.at.z),
      to: (speaker ?? newcomer ?? glanceAt(id, others, this.#seconds)).at.id,
      nod: speaker && self.talkedAgo > KEEPS_THE_FLOOR ? nodAt(id, this.#seconds) : 0,
    };
  }

  #follow(at: Stander, dt: number): void {
    const member = this.#members.get(at.id);
    const talkedAgo = at.voice > 0 ? 0 : (member?.talkedAgo ?? Infinity) + dt;
    if (member && at.isFree && between(member.at, at) < STAYS_WITHIN) {
      member.stillFor += dt;
      member.talkedAgo = talkedAgo;
      return;
    }
    if (member) this.#leave(member);
    this.#members.set(at.id, { at, stillFor: 0, talkedAgo, beside: new Set() });
  }

  #leave(member: Member): void {
    this.#members.delete(member.at.id);
    for (const other of member.beside) other.beside.delete(member);
  }

  #circleOf(self: Member): readonly Member[] {
    const reached = new Set([self]);
    for (const member of reached) for (const other of member.beside) reached.add(other);
    reached.delete(self);
    return [...reached].filter(({ at }) => between(at, self.at) < HEARS_WITHIN).sort((a, b) => (a.at.id < b.at.id ? -1 : 1));
  }
}
