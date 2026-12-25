import type { Bench } from "@t3-office/protocol";
import { ease } from "../openness.ts";

export function chanceOf(...numbers: readonly number[]): number {
  let hash = 2166136261;
  for (const number of numbers) {
    hash = Math.imul(hash ^ (number | 0), 16777619);
    hash = Math.imul(hash ^ (hash >>> 15), 2246822519);
  }
  return ((hash ^ (hash >>> 13)) >>> 0) / 4294967296;
}

export function wander(clock: number, seed: number, seconds: number): number {
  const [first, second] = [chanceOf(seed, 1), chanceOf(seed, 2)];
  const turns = (clock / seconds) * Math.PI * 2;
  return 0.62 * Math.sin(turns + first * 20) + 0.38 * Math.sin(turns * (1.7 + second * 0.6) + second * 20);
}

export interface Turn {
  readonly count: number;
  readonly since: number;
}

export function turnAt(clock: number, seconds: number, offset = 0): Turn {
  const count = Math.floor(clock / seconds + offset);
  return { count, since: (clock / seconds + offset - count) * seconds };
}

export type Note = Pick<Bench, "work" | "at"> | null;

export const sinceOf = (note: Note, clock: number): number => (note ? clock - note.at / 1000 : Infinity);

export interface Span {
  readonly rise: number;
  readonly until: number;
  readonly gone: number;
}

export function swell(since: number, { rise, until, gone }: Span): number {
  return since < 0 ? 0 : ease(since / rise) * (1 - ease((since - until) / (gone - until)));
}

export const dayOf = (clock: number, hour: number): number => Math.round((clock / 3600 - hour) / 24);
