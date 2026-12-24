import type { ThingState } from "@t3-office/protocol";
import { type Clay, readClay, writeClay } from "./clay.ts";
import type { Dip, Pot } from "./pot.ts";

const DIGITS = 36;
const DRY_AFTER = 20_000;
export const FIRING = 24_000;
const COOLING = 30_000;
const HEATS_UP = 5_000;

type Made = NonNullable<ThingState["made"]>;

const digit = (share: number) => Math.round(share * (DIGITS - 1)).toString(DIGITS);
const share = (text: string) => parseInt(text, DIGITS) / (DIGITS - 1);

export const noteThrown = (clay: Clay): string => `c${writeClay(clay)}`;
export const noteDipped = ({ glaze, from, to }: Dip): string => `g${glaze}${digit(from)}${digit(to)}`;
export const noteFired = (seed: number): string => `f${seed.toString(DIGITS)}`;

function heatAfter(age: number): number {
  if (age < FIRING) return Math.min(1, age / HEATS_UP);
  return Math.max(0, 1 - (age - FIRING) / COOLING) ** 2;
}

export function potOf(made: Made, now: number): Pot | null {
  const notes = (kind: string) => made.filter(({ what }) => what.startsWith(kind));
  const thrown = notes("c").at(-1);
  if (!thrown) return null;
  const fired = notes("f")[0];
  const age = fired ? now - fired.at : 0;
  const isBefore = ({ at }: Made[number]) => !fired || at < fired.at;
  return {
    clay: readClay(thrown.what.slice(1)),
    dips: notes("g").filter(isBefore).map(({ what }) => ({ glaze: Number(what[1]), from: share(what[2]!), to: share(what[3]!) })),
    state: age > FIRING ? "fired" : now - thrown.at > DRY_AFTER ? "dry" : "wet",
    heat: fired ? heatAfter(age) : 0,
    seed: fired ? parseInt(fired.what.slice(1), DIGITS) : 0,
  };
}

export function isStillChanging(made: Made, now: number): boolean {
  const last = made.at(-1);
  return last !== undefined && now - last.at < FIRING + COOLING;
}
