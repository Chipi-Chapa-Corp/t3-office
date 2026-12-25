import type { LiveRoom, Moment, Ring } from "../../venues/venue.ts";
import type { Vec } from "../../world/sculptor.ts";

const MOVES_FOR = 0.45;

export interface Handle {
  readonly at: Vec;
  readonly verbs: readonly [on: string, off: string];
  readonly rings: readonly [on: Ring, off: Ring];
  readonly lasts: number;
}

export interface Switched {
  readonly isOn: boolean;
  readonly share: number;
  readonly since: number;
}

export class Glide {
  #at: number | null = null;

  toward(target: number, dt: number, seconds = MOVES_FOR): number {
    if (this.#at === null) return (this.#at = target);
    const step = dt / seconds;
    this.#at += Math.max(-step, Math.min(step, target - this.#at));
    return this.#at;
  }
}

export const eased = (share: number) => share * share * (3 - 2 * share);

export function switchBy(live: LiveRoom, { at, verbs, rings, lasts }: Handle, name = "on"): (moment: Moment) => Switched {
  const glide = new Glide();
  let wasOn: boolean | null = null;
  return ({ clock, dt }) => {
    const note = live.notes.read(name);
    const since = note ? clock - note.at / 1000 : 0;
    const isOn = note !== null && since < lasts;
    if (wasOn !== null && wasOn !== isOn) live.play(rings[isOn ? 0 : 1], at);
    wasOn = isOn;
    live.offer({ at, verb: verbs[isOn ? 1 : 0], press: () => live.notes.write(name, isOn ? "" : "on") });
    return { isOn, share: eased(glide.toward(isOn ? 1 : 0, dt)), since };
  };
}

export function whenRung(live: LiveRoom, name: string): (heard: () => void) => void {
  let last: number | null = null;
  return (heard) => {
    const at = live.notes.read(name)?.at ?? 0;
    if (last !== null && at > last) heard();
    last = at;
  };
}

export function everyBeat(seconds: number): (clock: number, beat: (nth: number) => void) => void {
  let last: number | null = null;
  return (clock, beat) => {
    const nth = Math.floor(clock / seconds);
    if (last !== null && nth > last) beat(nth);
    last = nth;
  };
}
