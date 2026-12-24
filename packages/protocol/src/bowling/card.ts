import { FULL_RACK, Roll } from "./roll.ts";
import { isGameOver, isTurnOver } from "./score.ts";
import { readShot, SHOT_RANGES, type ShotRecord, ShotSchema } from "./shot.ts";

const FIELDS = ["ball", "acrossMm", "slopePer10000", "speedCm", "hookPer100"] as const;
const SHOT_LETTERS = 9;
const CARD = new RegExp(`^([0-9a]{0,20})/((?:[0-9a-z]{${SHOT_LETTERS}}){1,2})$`);
const PATIENCE_MS = 45_000;

export interface Card {
  readonly rolls: readonly number[];
  readonly shots: readonly ShotRecord[];
}

export interface Seat {
  readonly by: string;
  readonly at: number;
  readonly rolls: readonly number[];
}

export interface Played {
  readonly card: Card;
  readonly before: readonly number[];
  readonly last: Roll;
}

function packShot(shot: ShotRecord): string {
  const packed = FIELDS.reduce((sum, name) => {
    const [from, to] = SHOT_RANGES[name];
    return sum * (to - from + 1) + shot[name] - from;
  }, 0);
  return packed.toString(36).padStart(SHOT_LETTERS, "0");
}

function unpackShot(letters: string): ShotRecord | null {
  let packed = Number.parseInt(letters, 36);
  const fields = FIELDS.toReversed().map((name) => {
    const [from, to] = SHOT_RANGES[name];
    const count = to - from + 1;
    const value = (packed % count) + from;
    packed = Math.floor(packed / count);
    return [name, value];
  });
  return packed === 0 ? ShotSchema.parse(Object.fromEntries(fields)) : null;
}

export function writeCard({ rolls, shots }: Card): string {
  return `${rolls.map((down) => down.toString(36)).join("")}/${shots.map(packShot).join("")}`;
}

export function readCard(note: string): Card | null {
  const [, rolls, letters] = CARD.exec(note) ?? [];
  if (rolls === undefined || letters === undefined) return null;
  const shots = Array.from({ length: letters.length / SHOT_LETTERS }, (_, i) => unpackShot(letters.slice(i * SHOT_LETTERS, (i + 1) * SHOT_LETTERS)));
  return shots.every((shot) => shot !== null) ? { rolls: [...rolls].map((down) => Number.parseInt(down, 36)), shots } : null;
}

function finish(roll: Roll): Roll {
  while (!roll.isOver) roll.advance();
  return roll;
}

export function replay(card: Card, known: Played | null = null): Played {
  const { rolls, shots } = card;
  const earlier = shots.slice(0, -1);
  if (earlier.length === 0) return { card, before: rolls, last: new Roll(readShot(shots[0]!), FULL_RACK) };
  const first = { rolls, shots: earlier };
  const played = known && writeCard(known.card) === writeCard(first) ? known : replay(first);
  const { standing } = finish(played.last);
  return { card, before: rollsAfter(played), last: new Roll(readShot(shots.at(-1)!), standing) };
}

export function rollsAfter({ before, last }: Played): readonly number[] {
  return [...before, last.pins.length - last.standing.length];
}

export function throwNext(played: Played | null, shot: ShotRecord): Card {
  if (!played) return { rolls: [], shots: [shot] };
  const { card, last } = played;
  const rolls = rollsAfter(played);
  if (isGameOver(rolls)) return { rolls: [], shots: [shot] };
  return isTurnOver(rolls) || last.standing.length === 0 ? { rolls, shots: [shot] } : { rolls: card.rolls, shots: [...card.shots, shot] };
}

export function seatToThrow(id: string, seats: readonly (Seat | null)[], present: ReadonlySet<string>, now: number): number | null {
  const taken = seats.map((seat) => (seat && present.has(seat.by) ? seat : null));
  const latest = taken.reduce((last, seat) => (seat && (!last || seat.at > last.at) ? seat : last), null);
  const own = taken.findIndex((seat) => seat?.by === id);
  const free = own < 0 ? taken.indexOf(null) : own;
  if (!latest) return free;
  const next = taken.find((seat) => seat && seat !== latest && !isGameOver(seat.rolls));
  const isOpen = !isTurnOver(latest.rolls);
  const due = isOpen || !next ? latest : next;
  if (now - latest.at > PATIENCE_MS) return free < 0 ? taken.indexOf(due) : free;
  if (own >= 0) return due.by === id ? own : null;
  return isOpen || free < 0 ? null : free;
}
