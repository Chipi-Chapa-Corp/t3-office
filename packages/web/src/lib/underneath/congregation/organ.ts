import { ANSWER, QUESTION } from "../motif.ts";

export const PEDALS = [...new Set(QUESTION.map(({ midi }) => midi))].toSorted((a, b) => a - b);
const WANTED = ANSWER.map(({ midi }) => PEDALS.indexOf(midi));

export const TREAD = "tread:";
export const tread = (pedal: number): string => `${TREAD}${pedal}`;

export function answered(deeds: readonly { readonly what: string }[]): number {
  let right = 0;
  for (const { what } of deeds) {
    const [verb, pedal] = what.split(":");
    if (verb !== "tread" || right === WANTED.length) continue;
    if (Number(pedal) === WANTED[right]) right += 1;
    else right = Number(pedal) === WANTED[0] ? 1 : 0;
  }
  return right;
}

export const isAnswered = (deeds: readonly { readonly what: string }[]): boolean => answered(deeds) === WANTED.length;
