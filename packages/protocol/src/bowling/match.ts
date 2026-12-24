import { FULL_RACK, Roll, ROLL_STEPS_PER_SECOND } from "./roll.ts";
import { isGameOver, isTurnOver, PINS } from "./score.ts";
import { readShot, type ShotRecord, type StandingPin } from "./shot.ts";

const MOST_BOWLERS = 4;
const PATIENCE_MS = 45_000;
const MACHINE_MS = 5_900;
const HANDOVER_MS = 1_500;
const REMEMBERED_MS = 10 * 60_000;

export interface Bowler {
  readonly id: string;
  readonly name: string;
  readonly rolls: readonly number[];
}

export interface Throw {
  readonly by: string;
  readonly lane: 0 | 1;
  readonly shot: ShotRecord;
  readonly standing: readonly StandingPin[];
  readonly at: number;
  readonly clearAt: number;
}

export interface MatchRecord {
  readonly bowlers: readonly Bowler[];
  readonly turn: number;
  readonly lane: 0 | 1;
  readonly standing: readonly StandingPin[];
  readonly throws: readonly [Throw | null, Throw | null];
  readonly freeAt: number;
  readonly since: number;
}

export type Refusal = "not your turn" | "the pins are not ready" | "the lane is full";

export function emptyMatch(now: number): MatchRecord {
  return { bowlers: [], turn: 0, lane: 0, standing: FULL_RACK, throws: [null, null], freeAt: now, since: now };
}

function outcomeOf(shot: ShotRecord, standing: readonly StandingPin[]): Roll {
  const roll = new Roll(readShot(shot), standing);
  while (!roll.isOver) roll.advance();
  return roll;
}

function isFresh({ bowlers, since }: MatchRecord, now: number): boolean {
  return bowlers.length === 0 || now - since > REMEMBERED_MS || bowlers.every(({ rolls }) => isGameOver(rolls));
}

export function refusalOf(match: MatchRecord, by: string, now: number): Refusal | null {
  if (now < match.freeAt) return "the pins are not ready";
  if (isFresh(match, now)) return null;
  const { bowlers, turn, since } = match;
  if (bowlers[turn]!.id === by) return null;
  const isKnown = bowlers.some(({ id }) => id === by);
  if (!isKnown && bowlers.length >= MOST_BOWLERS) return "the lane is full";
  const isOpening = !isKnown && bowlers.every(({ rolls }) => rolls.length <= 2) && match.standing.length === PINS;
  return isOpening || now - Math.max(since, match.freeAt) > PATIENCE_MS ? null : "not your turn";
}

export function throwIn(match: MatchRecord, by: Pick<Bowler, "id" | "name">, shot: ShotRecord, now: number): MatchRecord {
  const from = isFresh(match, now) ? { ...emptyMatch(now), lane: match.lane, throws: match.throws } : match;
  const known = from.bowlers.findIndex(({ id }) => id === by.id);
  const bowlers = known < 0 ? [...from.bowlers, { ...by, rolls: [] }] : from.bowlers;
  const turn = known < 0 ? bowlers.length - 1 : known;
  const isInterrupted = turn !== from.turn && from.standing.length < PINS;
  const standing = isInterrupted ? FULL_RACK : from.standing;
  const roll = outcomeOf(shot, standing);
  const left = roll.standing;
  const rolls = [...bowlers[turn]!.rolls, standing.length - left.length];
  const played = bowlers.map((bowler, i) => (i === turn ? { ...bowler, name: by.name, rolls } : bowler));
  const isDone = isTurnOver(rolls);
  const { lane } = from;
  const clearAt = now + (roll.step / ROLL_STEPS_PER_SECOND) * 1000 + MACHINE_MS;
  const thrown: Throw = { by: by.id, lane, shot, standing, at: now, clearAt };
  const otherClearAt = from.throws[lane === 0 ? 1 : 0]?.clearAt ?? now;
  return {
    bowlers: played,
    turn: isDone ? (turn + 1) % played.length : turn,
    lane: isDone ? (lane === 0 ? 1 : 0) : lane,
    standing: isDone || left.length === 0 ? FULL_RACK : left,
    throws: lane === 0 ? [thrown, from.throws[1]] : [from.throws[0], thrown],
    freeAt: isDone ? Math.max(now + HANDOVER_MS, otherClearAt) : clearAt,
    since: now,
  };
}
