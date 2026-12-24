export type Fretting = readonly (number | null)[];

export interface Stroke {
  readonly at: number;
  readonly strength: number;
  readonly isUp: boolean;
  readonly strings: "all" | "lowest" | "highest";
}

export interface Tuning {
  readonly open: readonly number[];
  readonly chords: readonly Fretting[];
  readonly strokes: readonly Stroke[];
}

export const CHORD_NAMES = ["G", "Em", "C", "D", "Am", "Bm", "Cadd9", "Dsus4"] as const;
export const EIGHTH = 0.3;
export const BAR = EIGHTH * 8;

const strum = (eighth: number, strength: number, isUp = false): Stroke => ({ at: eighth * EIGHTH, strength, isUp, strings: "all" });
const pluck = (eighth: number, strength: number, strings: "lowest" | "highest"): Stroke => ({ at: eighth * EIGHTH, strength, isUp: false, strings });

const STRUMMED = [strum(0, 1), strum(2, 0.82), strum(3, 0.5, true), strum(5, 0.55, true), strum(6, 0.85), strum(7, 0.5, true)] as const;
const WALKED = [pluck(0, 1, "lowest"), pluck(3, 0.7, "lowest"), pluck(4, 0.85, "highest"), pluck(6, 0.75, "lowest"), pluck(7, 0.6, "highest")] as const;

export const GUITAR: Tuning = {
  open: [40, 45, 50, 55, 59, 64],
  chords: [
    [3, 2, 0, 0, 0, 3],
    [0, 2, 2, 0, 0, 0],
    [null, 3, 2, 0, 1, 0],
    [null, null, 0, 2, 3, 2],
    [null, 0, 2, 2, 1, 0],
    [null, 2, 4, 4, 3, 2],
    [null, 3, 2, 0, 3, 0],
    [null, null, 0, 2, 3, 3],
  ],
  strokes: STRUMMED,
};

export const UKULELE: Tuning = {
  open: [67, 60, 64, 69],
  chords: [
    [0, 2, 3, 2],
    [0, 4, 3, 2],
    [0, 0, 0, 3],
    [2, 2, 2, 0],
    [2, 0, 0, 0],
    [4, 2, 2, 2],
    [0, 2, 0, 3],
    [0, 2, 3, 0],
  ],
  strokes: STRUMMED,
};

export const BASS: Tuning = {
  open: [28, 33, 38, 43],
  chords: [
    [3, 5, null, null],
    [0, 2, null, null],
    [null, 3, 5, null],
    [null, 5, 7, null],
    [null, 0, 2, null],
    [null, 2, 4, null],
    [null, 3, 5, null],
    [null, 5, 7, null],
  ],
  strokes: WALKED,
};

export function notesOf({ open, chords }: Tuning, chord: number): (number | null)[] {
  return chords[chord]!.map((fret, string) => (fret === null ? null : open[string]! + fret));
}

export function stringsOf(notes: readonly (number | null)[], { strings, isUp }: Stroke): number[] {
  const sounding = notes.flatMap((note, string) => (note === null ? [] : [string]));
  if (strings === "lowest") return sounding.slice(0, 1);
  if (strings === "highest") return sounding.slice(-1);
  return isUp ? sounding.toReversed().slice(0, 4) : sounding;
}

export function strumHand({ strokes }: Tuning, seconds: number): number {
  const next = strokes.findIndex(({ at }) => at > seconds);
  const last = strokes.at(next < 0 ? -1 : next - 1)!;
  const [here, there] = [last.isUp ? 1 : -1, next < 0 ? 1 : strokes[next]!.isUp ? -1 : 1];
  const span = (next < 0 ? BAR : strokes[next]!.at) - last.at;
  const share = Math.min(1, Math.max(0, (seconds - last.at) / span));
  const swept = Math.min(1, ((seconds - last.at) / EIGHTH) * 2.5);
  const through = -here + 2 * here * swept * swept * (3 - 2 * swept);
  return swept < 1 ? through : here + (there - here) * share * share * (3 - 2 * share);
}
