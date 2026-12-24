import type { Bench } from "@t3-office/protocol";
import { isTurnOver, type Played, readCard, replay, type Roll, ROLL_STEPS_PER_SECOND, rollsAfter, type Seat, seatToThrow, type ShotRecord, throwNext, writeCard } from "@t3-office/protocol/bowling";
import { CYCLE, PAUSE, type Rack, secondsOf } from "./machine.ts";

const CATCHES_UP = 60;
const CALLED_FOR = 4;

interface Bowling {
  readonly by: string;
  readonly at: number;
  readonly work: string;
  readonly played: Played;
}

export type Call = "STRIKE!" | "SPARE!";

export class LaneGame {
  #seats: readonly (Bowling | null)[] = [];
  #now = 0;

  step(notes: readonly (Bench | null)[], clock: number): void {
    this.#now = clock;
    this.#seats = notes.map((note, i) => {
      const before = this.#seats[i] ?? null;
      if (!note) return null;
      if (before && before.work === note.work) return { ...before, by: note.by, at: note.at };
      const card = readCard(note.work);
      return card && { by: note.by, at: note.at, work: note.work, played: replay(card, before?.played) };
    });
    for (const seat of this.#seats) {
      if (!seat) continue;
      const { last } = seat.played;
      const wanted = Math.floor((clock - seat.at / 1000) * ROLL_STEPS_PER_SECOND);
      for (let i = 0; i < CATCHES_UP && last.step < wanted && !last.isOver; i += 1) last.advance();
    }
  }

  get #latest(): Bowling | null {
    return this.#seats.reduce((last, seat) => (seat && (!last || seat.at > last.at) ? seat : last), null);
  }

  get roll(): Roll | null {
    return this.#latest?.played.last ?? null;
  }

  get rack(): Rack {
    const latest = this.#latest;
    return latest && !isTurnOver(rollsAfter(latest.played)) && latest.played.last.standing.length > 0 ? "keep" : "fresh";
  }

  get sinceRest(): number {
    const latest = this.#latest;
    if (!latest?.played.last.isOver) return 0;
    return Math.min(CYCLE[this.rack], Math.max(0, this.sinceOver - PAUSE));
  }

  get sinceOver(): number {
    const latest = this.#latest;
    return latest?.played.last.isOver ? this.#now - latest.at / 1000 - secondsOf(latest.played.last) : -Infinity;
  }

  get sinceThrow(): number {
    const latest = this.#latest;
    return latest ? this.#now - latest.at / 1000 : Infinity;
  }

  get ball(): number | null {
    return this.#latest?.played.card.shots.at(-1)!.ball ?? null;
  }

  get isReady(): boolean {
    const { roll } = this;
    return !roll || (roll.isOver && this.sinceRest >= CYCLE[this.rack]);
  }

  get call(): Call | null {
    const latest = this.#latest;
    if (!latest) return null;
    const { last } = latest.played;
    if (!last.isOver || last.standing.length > 0 || this.sinceOver > CALLED_FOR) return null;
    return last.pins.length === 10 ? "STRIKE!" : "SPARE!";
  }

  get seats(): readonly (Seat | null)[] {
    return this.#seats.map((seat) => seat && { by: seat.by, at: seat.at, rolls: seat.played.last.isOver ? rollsAfter(seat.played) : seat.played.before });
  }

  dueSeat(present: ReadonlySet<string>): number {
    const seats = this.seats;
    return seats.findIndex((seat) => seat && seatToThrow(seat.by, seats, present, this.#now * 1000) !== null);
  }

  seatFor(id: string, present: ReadonlySet<string>): number | null {
    return this.isReady ? seatToThrow(id, this.seats, present, this.#now * 1000) : null;
  }

  noteOf(seat: number, id: string, shot: ShotRecord): string {
    const own = this.#seats[seat];
    return writeCard(throwNext(own?.by === id ? own.played : null, shot));
  }
}
