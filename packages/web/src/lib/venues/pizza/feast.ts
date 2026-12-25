import { type Song, type Tone, tonesBetween } from "../kitchen/song.ts";
import { SLICES } from "./pie.ts";

const TIMES = { lands: [0, 1.3], clears: [0.2, 1], sauce: [1.4, 2.7], cheese: [2.5, 3.9], basil: [3.7, 4.8], roars: [4.9, 6], bakes: [5.4, 10], calms: [10, 12.5] } as const;
const LASTS = 150;
const LEAVES = 1.2;
export const TALLIES = 15;

const TARANTELLA: Song = {
  steps: [0, null, 0, 2, 3, 2, 0, null, -5, 0, null, null, 2, null, 2, 3, 5, 3, 2, null, -5, 2, null, null, 3, null, 3, 5, 7, 5, 3, 5, 3, 2, 3, 2, 0, 2, 0, -1, 0, -1, 0, null, null, 0, null, null],
  beat: 0.17,
  root: 440,
  bar: 3,
  bass: [-24, -17, -24, -17, -17, -13, -17, -13, -21, -17, -21, -17, -17, -13, -24, -24],
};
const DANCE = { from: 4.9, seconds: 57 } as const;

export interface Feast {
  readonly count: number;
  readonly eaten: number;
  readonly since: number;
}

export interface FeastLook {
  readonly isThere: boolean;
  readonly isReady: boolean;
  readonly landed: number;
  readonly cleared: number;
  readonly sauce: number;
  readonly cheese: number;
  readonly basil: number;
  readonly heat: number;
  readonly roar: number;
}

export const writeFeast = ({ count, eaten, since }: Feast): string => `${count}.${eaten}.${Math.round(since * 1000)}`;
export function readFeast(work: string): Feast {
  const [count, eaten, since] = work.split(".").map(Number) as [number, number, number];
  return { count, eaten, since: since / 1000 };
}

export function feastAt({ eaten, since }: Feast, clock: number, sinceBite: number): FeastLook {
  const seconds = clock - since;
  const share = ([from, to]: readonly [number, number]) => {
    const part = Math.min(1, Math.max(0, (seconds - from) / (to - from)));
    return part * part * (3 - 2 * part);
  };
  const isThere = seconds < LASTS && (eaten < SLICES || sinceBite < LEAVES);
  return {
    isThere,
    isReady: isThere && seconds > TIMES.bakes[1] && eaten < SLICES,
    landed: share(TIMES.lands),
    cleared: isThere ? share(TIMES.clears) : 0,
    sauce: share(TIMES.sauce),
    cheese: share(TIMES.cheese),
    basil: share(TIMES.basil),
    heat: share(TIMES.bakes),
    roar: isThere ? share(TIMES.roars) * (1 - share(TIMES.calms)) : 0,
  };
}

export const danceBetween = (before: number, now: number): readonly Tone[] => tonesBetween(TARANTELLA, before - DANCE.from, now - DANCE.from, DANCE.seconds);
export const isDancing = (seconds: number): boolean => seconds > DANCE.from && seconds < DANCE.from + DANCE.seconds;
export const catchTone = (size: number): number => TARANTELLA.root * 2 ** ([0, 3, 7, 12, 15, 19][size - 4]! / 12);
