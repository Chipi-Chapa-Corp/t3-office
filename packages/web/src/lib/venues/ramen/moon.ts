import { type Song, type Tone, tonesBetween } from "../kitchen/song.ts";
import { isBroth, type Item, type Meal } from "./meal.ts";

const SIGNS: readonly ((item: Item) => boolean)[] = [isBroth, (item) => item === "noodles", (item) => item === "seaweed", (item) => item === "egg"];
export const WHOLE = SIGNS.length;
export const NIGHT = { seconds: 72, rises: 5, falls: 4 } as const;
export const TABLETS = 12;

const SONG: Song = {
  steps: [12, null, 7, 5, 7, null, null, null, 1, 0, null, 5, 7, null, null, null, 10, null, 12, 13, 12, null, 7, null, 5, 7, 1, null, 0, null, null, null],
  beat: 0.42,
  root: 293.66,
  bar: 8,
  bass: [-12, -11, -12, -12],
};
const LINE = SONG.steps.length / WHOLE;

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

export const lineBetween = (read: number, before: number, now: number): readonly Tone[] =>
  read === 0 ? [] : tonesBetween({ ...SONG, steps: SONG.steps.slice((read - 1) * LINE, read * LINE), bass: [] }, before, now, LINE * SONG.beat);

export const nightSongBetween = (before: number, now: number): readonly Tone[] => tonesBetween(SONG, before, now, NIGHT.seconds);
