import type { Bench } from "@t3-office/protocol";
import { blend } from "../../world/sculptor.ts";

export const LEVELS = [40, 110, 165, 215, 250] as const;
export const PAPER = { seconds: 48, low: 40, high: 250 } as const;
const [LOADED, DRUM] = [60, 7];
const FORGOTTEN = 64;
const STARTS_AT = 2;
const STEP = 0.25;
const TOGETHER = 0.5;
const MOST_CHANGES = 14;
const COLOURS_FROM = 135;
const SAME_LINE = { usual: 13, furthest: 36, from: 40 } as const;
const COLORS = [[0, 0x9fa765], [0.3, 0xc6b06a], [0.62, 0xa06a38], [1, 0x5b3421], [1.45, 0x2f1c15], [2.1, 0x14100f]] as const;

export interface Change {
  readonly at: number;
  readonly level: number;
}

export interface Batch {
  readonly since: number;
  readonly dropped: number | null;
  readonly changes: readonly Change[];
}

export const LINES = {
  house: { changes: [{ at: 0, level: 2 }, { at: 14, level: 3 }, { at: 30, level: 4 }], drops: 43 },
  ridge: { changes: [{ at: 0, level: 4 }, { at: 9, level: 1 }, { at: 17, level: 4 }, { at: 26, level: 0 }, { at: 34, level: 3 }], drops: 45 },
} as const satisfies Readonly<Record<string, { readonly changes: readonly Change[]; readonly drops: number }>>;
export type Line = keyof typeof LINES;

export const load = (since: number): Batch => ({ since, dropped: null, changes: [{ at: 0, level: STARTS_AT }] });

const inTenths = (seconds: number): string => Math.round(seconds * 10).toString(36).padStart(2, "0");
const outOfTenths = (text: string): number => Number.parseInt(text, 36) / 10;

export const writeBatch = ({ since, dropped, changes }: Batch): string =>
  [Math.round(since * 1000).toString(36), dropped === null ? "" : inTenths(dropped), changes.map(({ at, level }) => inTenths(at) + level).join("")].join(".");

export function readBatch({ work }: Pick<Bench, "work">): Batch {
  const [since, dropped, changes] = work.split(".") as [string, string, string];
  return {
    since: Number.parseInt(since, 36) / 1000,
    dropped: dropped === "" ? null : outOfTenths(dropped),
    changes: Array.from({ length: changes.length / 3 }, (_, i) => ({ at: outOfTenths(changes.slice(i * 3, i * 3 + 2)), level: Number(changes[i * 3 + 2]) })),
  };
}

export const dropOf = (batch: Batch, clock: number): number | null => batch.dropped ?? (clock - batch.since > FORGOTTEN ? FORGOTTEN : null);
export const levelOf = ({ changes }: Batch): number => changes.at(-1)!.level;

export function turnGas(batch: Batch, seconds: number, by: 1 | -1): Batch | null {
  const level = levelOf(batch) + by;
  if (level < 0 || level >= LEVELS.length) return null;
  const last = batch.changes.at(-1)!;
  if (seconds - last.at < TOGETHER) return { ...batch, changes: [...batch.changes.slice(0, -1), { at: last.at, level }] };
  return batch.changes.length < MOST_CHANGES ? { ...batch, changes: [...batch.changes, { at: seconds, level }] } : null;
}

export function heatAt(changes: readonly Change[], seconds: number): number {
  let heat = LOADED;
  for (const [i, { at, level }] of changes.entries()) {
    const until = Math.min(changes[i + 1]?.at ?? Infinity, seconds);
    if (until > at) heat = LEVELS[level]! + (heat - LEVELS[level]!) * Math.exp((at - until) / DRUM);
  }
  return heat;
}

function browning(changes: readonly Change[], seconds: number): number {
  let sum = 0;
  for (let at = 0; at < seconds; at += STEP) sum += Math.max(0, heatAt(changes, at) - COLOURS_FROM) * STEP;
  return sum;
}
const HOUSE_BROWN = browning(LINES.house.changes, LINES.house.drops);
export const degreeAt = ({ changes }: Pick<Batch, "changes">, seconds: number): number => browning(changes, seconds) / HOUSE_BROWN;

export function colorOf(degree: number): number {
  const next = COLORS.findIndex(([from]) => from > degree);
  if (next < 1) return COLORS.at(next === 0 ? 0 : -1)![1];
  const [[from, pale], [to, dark]] = [COLORS[next - 1]!, COLORS[next]!];
  return blend(pale, dark, (degree - from) / (to - from));
}

export function isOnLine({ changes }: Pick<Batch, "changes">, seconds: number, line: Line): boolean {
  const until = Math.min(seconds, LINES[line].drops);
  const apart = Array.from({ length: Math.floor(until / STEP) }, (_, i) => Math.abs(heatAt(changes, i * STEP) - heatAt(LINES[line].changes, i * STEP)));
  return Math.max(...apart) < SAME_LINE.furthest && apart.reduce((sum, by) => sum + by, 0) / apart.length < SAME_LINE.usual;
}

export const lineOf = (batch: Batch, dropped: number): Line | null => (dropped < SAME_LINE.from ? null : (Object.keys(LINES) as Line[]).find((line) => isOnLine(batch, dropped, line)) ?? null);

const OF_THE_HOUSE: Batch = { since: 0, dropped: LINES.house.drops, changes: [{ at: 0, level: 2 }, { at: 14.6, level: 3 }, { at: 29.2, level: 4 }] };
export const batchIn = (bench: Bench | null): Batch => (bench ? readBatch(bench) : OF_THE_HOUSE);
export const finishedDegree = (batch: Batch, clock: number): number => {
  const dropped = dropOf(batch, clock);
  return dropped === null ? 1 : degreeAt(batch, dropped);
};
