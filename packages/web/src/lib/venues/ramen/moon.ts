import { isBroth, type Item, type Meal } from "./meal.ts";

const SIGNS: readonly ((item: Item) => boolean)[] = [isBroth, (item) => item === "noodles", (item) => item === "seaweed", (item) => item === "egg"];
export const WHOLE = SIGNS.length;
export const NIGHT = { seconds: 72, rises: 5, falls: 4 } as const;
export const TABLETS = 12;

const BEAT = 0.42;
const SONG: readonly (number | null)[] = [12, null, 7, 5, 7, null, null, null, 1, 0, null, 5, 7, null, null, null, 10, null, 12, 13, 12, null, 7, null, 5, 7, 1, null, 0, null, null, null];
const LINE = SONG.length / WHOLE;
const ROOT = 293.66;

export function signsRead({ items }: Pick<Meal, "items">): number {
  const isRight = items.length <= WHOLE && items.every((item, i) => SIGNS[i]!(item));
  return isRight ? items.length : 0;
}
export const isMoonBowl = (meal: Meal): boolean => signsRead(meal) === WHOLE;

export const nightAt = (seconds: number): number => Math.max(0, Math.min(1, seconds / NIGHT.rises, (NIGHT.seconds - seconds) / NIGHT.falls));

export interface Moons {
  readonly count: number;
  readonly seat: number;
}

export const writeMoons = ({ count, seat }: Moons): string => `${count}.${seat}`;
export function readMoons(work: string): Moons {
  const [count, seat] = work.split(".").map(Number) as [number, number];
  return { count, seat };
}

export interface Tone {
  readonly hertz: number;
  readonly isLow: boolean;
}

const hertzOf = (step: number): number => ROOT * 2 ** (step / 12);
const isDue = (beat: number, before: number, now: number): boolean => beat * BEAT > before && beat * BEAT <= now;

export function lineBetween(read: number, before: number, now: number): readonly Tone[] {
  return SONG.slice(Math.max(0, read - 1) * LINE, read * LINE).flatMap((step, beat) => (step !== null && isDue(beat, before, now) ? [{ hertz: hertzOf(step), isLow: false }] : []));
}

export function nightSongBetween(before: number, now: number): readonly Tone[] {
  return Array.from({ length: Math.floor(NIGHT.seconds / BEAT) }, (_, beat) => beat).flatMap((beat) => {
    if (!isDue(beat, before, now)) return [];
    const step = SONG[beat % SONG.length]!;
    return [...(step === null ? [] : [{ hertz: hertzOf(step), isLow: false }]), ...(beat % LINE === 0 ? [{ hertz: hertzOf((beat / LINE) % 4 === 1 ? -11 : -12), isLow: true }] : [])];
  });
}
