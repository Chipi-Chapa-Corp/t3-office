export interface Chord {
  readonly root: number;
  readonly intervals: readonly number[];
}

export interface Song {
  readonly bpm: number;
  readonly meter: number;
  readonly repeats: number;
  readonly swing: { readonly grid: number; readonly amount: number };
  readonly warmth: number;
  readonly echo: number;
  readonly chords: string;
  readonly melody: string;
}

export interface MelodyNote {
  readonly midi: number | null;
  readonly beats: number;
}

const NOTE_OFFSETS: Readonly<Record<string, number>> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

const CHORD_INTERVALS: Readonly<Record<string, readonly number[]>> = {
  "": [0, 4, 7],
  "6": [0, 4, 7, 9],
  "7": [0, 4, 7, 10],
  "9": [0, 4, 7, 10, 14],
  "13": [0, 4, 10, 14, 21],
  m: [0, 3, 7],
  m6: [0, 3, 7, 9],
  m7: [0, 3, 7, 10],
  m9: [0, 3, 7, 10, 14],
  maj7: [0, 4, 7, 11],
  maj9: [0, 4, 7, 11, 14],
  sus: [0, 5, 7, 10],
};

function toPitchClass(name: string): number {
  const shift = name.endsWith("#") ? 1 : name.endsWith("b") ? -1 : 0;
  return (NOTE_OFFSETS[name[0]!]! + shift + 12) % 12;
}

export function parseChord(symbol: string): Chord {
  const match = /^([A-G][#b]?)([a-z0-9]*)$/.exec(symbol);
  const intervals = match && CHORD_INTERVALS[match[2]!];
  if (!match || !intervals) throw new Error(`Unknown chord ${symbol}`);
  return { root: toPitchClass(match[1]!), intervals };
}

export function parseMelody(melody: string): MelodyNote[] {
  return melody.trim().split(/\s+/).map((token) => {
    const match = /^(?:r|([A-G][#b]?)(\d)):([\d.]+)$/.exec(token);
    if (!match) throw new Error(`Unknown note ${token}`);
    const [, name, octave, beats] = match;
    return { midi: name ? toPitchClass(name) + 12 * (Number(octave) + 1) : null, beats: Number(beats) };
  });
}

export function getSongBars({ chords, repeats }: Song): number {
  return chords.trim().split(/\s+/).length * repeats;
}
