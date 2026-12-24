import type { Log } from "../elsewhere/elsewhere.ts";

export type Told = Pick<ReturnType<Log["read"]>[number], "what" | "at">;

interface Unheard extends Told {
  readonly nth: number;
}

const PATIENCE = 5_000;

export class Ledger {
  readonly #log: Log;
  #unheard: Unheard[] = [];

  constructor(log: Log) {
    this.#log = log;
  }

  read(clock: number): readonly Told[] {
    const told = this.#log.read();
    this.#unheard = this.#unheard.filter(({ what, at, nth }) => this.#count(told, what) < nth && clock * 1000 - at < PATIENCE);
    return [...told, ...this.#unheard];
  }

  tell(what: string, clock: number): void {
    this.#unheard.push({ what, at: clock * 1000, nth: this.#count(this.read(clock), what) + 1 });
    this.#log.tell(what);
  }

  #count(deeds: readonly Told[], what: string): number {
    return deeds.filter((deed) => deed.what === what).length;
  }
}
