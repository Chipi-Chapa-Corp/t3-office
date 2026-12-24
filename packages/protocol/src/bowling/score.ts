export const PINS = 10;
const FRAMES = 10;

export interface Frame {
  readonly rolls: readonly number[];
  readonly total: number | null;
}

function isComplete(rolls: readonly number[], isLast: boolean): boolean {
  if (!isLast) return rolls[0] === PINS || rolls.length === 2;
  return rolls.length === 3 || (rolls.length === 2 && rolls[0]! + rolls[1]! < PINS);
}

export function framesOf(rolls: readonly number[]): Frame[] {
  const frames: Frame[] = [];
  let first = 0;
  let sum: number | null = 0;
  while (first < rolls.length && frames.length < FRAMES) {
    const isLast = frames.length === FRAMES - 1;
    const own: number[] = [];
    while (first + own.length < rolls.length && !isComplete(own, isLast)) own.push(rolls[first + own.length]!);
    const isMark = own[0] === PINS || own[0]! + (own[1] ?? 0) === PINS;
    const counted = isMark ? rolls.slice(first, first + 3) : own;
    const isKnown = isMark ? counted.length === 3 : isComplete(own, isLast);
    sum = isKnown && sum !== null ? sum + counted.reduce((all, pins) => all + pins, 0) : null;
    frames.push({ rolls: own, total: sum });
    first += own.length;
  }
  return frames;
}

export function isGameOver(rolls: readonly number[]): boolean {
  const last = framesOf(rolls)[FRAMES - 1];
  return last !== undefined && isComplete(last.rolls, true);
}

export function isTurnOver(rolls: readonly number[]): boolean {
  const frames = framesOf(rolls);
  const last = frames.at(-1);
  return last !== undefined && isComplete(last.rolls, frames.length === FRAMES);
}

export function pinsAwaiting(rolls: readonly number[]): number {
  const frames = framesOf(rolls);
  const last = frames.at(-1);
  if (!last || isTurnOver(rolls)) return PINS;
  const down = last.rolls.reduce((left, pins) => (left === pins ? PINS : left - pins), PINS);
  return down;
}
