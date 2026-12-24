import type { Bench } from "@t3-office/protocol";
import type { Pedals } from "./chassis.ts";

const KEY_STAYS_MS = 10 * 60_000;
const WEAKEST = 0.45;
const GEARS_HOLD = 0.4;
const CREEPS = 0.6;
const CRANKS = 5;
const COVER_SECONDS = 1.1;
const CLICKS_PER_TURN = 24;
const ALMOST_FULL = 0.05;

export interface Clockwork {
  readonly turns: number;
  readonly metresPerTurn: number;
  readonly key: { readonly ahead: number; readonly up: number; readonly lean: number };
}

export class Mainspring {
  readonly clockwork: Clockwork;
  wound = 0;
  coiled = 0;
  cover: number | null = null;
  hasKey = false;
  #heard: Bench | null = null;
  #told = 0;

  constructor(clockwork: Clockwork) {
    this.clockwork = clockwork;
  }

  get isFull(): boolean {
    return this.wound > this.clockwork.turns - ALMOST_FULL;
  }

  get clicks(): number {
    return Math.floor(this.coiled * CLICKS_PER_TURN);
  }

  hear(note: Bench | null, isAway: boolean, now: number): void {
    this.hasKey = isAway || (note !== null && now - note.at < KEY_STAYS_MS);
    if (!this.hasKey) this.wound = 0;
    else if (note && note !== this.#heard) this.wound = this.#told = Number(note.work);
    this.#heard = note;
    this.cover ??= this.hasKey ? 0 : 1;
  }

  crank(): string {
    return Math.min(this.clockwork.turns, this.wound + 1).toFixed(2);
  }

  pull({ drive, ...rest }: Pedals, speed: number): Pedals {
    const isBraking = drive * speed < 0;
    if (this.wound === 0 && !isBraking) return { ...rest, drive: Math.abs(speed) > CREEPS ? -Math.sign(speed) * GEARS_HOLD : 0 };
    const strength = WEAKEST + ((1 - WEAKEST) * this.wound) / this.clockwork.turns;
    return { ...rest, drive: isBraking ? drive : drive * strength };
  }

  tellSpent(): string | null {
    const isWorthTelling = this.#told - this.wound >= 1 || (this.wound === 0 && this.#told > 0);
    if (!isWorthTelling) return null;
    this.#told = this.wound;
    return this.wound.toFixed(2);
  }

  step(gone: number, dt: number): void {
    this.wound = Math.max(0, this.wound - Math.abs(gone) / this.clockwork.metresPerTurn);
    this.coiled += (this.wound - this.coiled) * (1 - Math.exp(-dt * CRANKS));
    const covering = dt / COVER_SECONDS;
    this.cover = Math.max(0, Math.min(1, this.cover! + (this.hasKey ? -covering : covering)));
  }
}
