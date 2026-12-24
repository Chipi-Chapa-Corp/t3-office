import type { Bench } from "@t3-office/protocol";
import { RAIL, SECRET } from "./rotunda.ts";

const ROLLS = 0.9;
const SINKS = 1.8;
const STAYS_OPEN = 45;
const MOVE = /^(\d+)>(\d+)$/;

export interface Ladder {
  readonly stop: number;
  readonly at: number;
  readonly opened: number;
}

const ease = (share: number) => share * share * (3 - 2 * share);
const clamp = (share: number) => Math.min(1, Math.max(0, share));

export function ladderNow(note: Bench | null, clock: number): Ladder {
  const move = MOVE.exec(note?.work ?? "");
  if (!note || !move) return { stop: RAIL.from, at: RAIL.from, opened: 0 };
  const [from, to] = [Number(move[1]), Number(move[2])];
  const since = clock - note.at / 1000;
  const at = from + (to - from) * ease(clamp(since / ROLLS));
  if (to !== SECRET) return { stop: to, at, opened: 0 };
  const rollsBack = ease(clamp((since - ROLLS - SINKS) / ROLLS));
  const opened = ease(clamp((since - ROLLS) / SINKS)) * (1 - ease(clamp((since - STAYS_OPEN + SINKS) / SINKS)));
  return { stop: since > STAYS_OPEN ? RAIL.to : SECRET, at: at - rollsBack, opened };
}

export function pushedTo(stop: number, away: 1 | -1): number {
  const next = stop + away;
  return next < RAIL.from || next > SECRET ? stop : next;
}
