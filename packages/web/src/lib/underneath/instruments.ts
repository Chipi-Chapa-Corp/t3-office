import type { Drum, Instrument, Part, Room, Score } from "../audio/score.ts";
import type { Note } from "../audio/perform.ts";
import type { Hit } from "../audio/score.ts";
import { BEATS_PER_BAR, TEMPO } from "./motif.ts";

const STEADY = { timing: 0.004, dynamics: 0.35, strum: 0, lazy: 0, skip: 0 } as const;

const PAD: Instrument = {
  attack: 0.9,
  release: 0.9,
  damp: 0,
  detune: 6,
  vibrato: { hz: 3.6, cents: 8 },
  air: { low: 120, high: 420, gain: 0.18 },
  low: { midi: 38, decay: 30, partials: [0, -5, -11, -16, -24, -30] },
  high: { midi: 62, decay: 30, partials: [0, -14, -20, -30, -38] },
};

const STRINGS: Instrument = {
  attack: 0.28,
  release: 0.5,
  damp: 0,
  detune: 7,
  vibrato: { hz: 4.8, cents: 13 },
  air: { low: 350, high: 1700, gain: 0.12, decay: 3 },
  low: { midi: 45, decay: 12, partials: [0, -4, -7, -11, -14, -17, -20, -23, -27, -30] },
  high: { midi: 74, decay: 10, partials: [0, -6, -10, -15, -19, -24, -30] },
};

const MUSIC_BOX: Instrument = {
  attack: 0.002,
  release: 1.2,
  damp: 0,
  low: { midi: 62, decay: 1.9, partials: [0, -19, -15, -30, -27, -38] },
  high: { midi: 89, decay: 0.8, partials: [0, -22, -26, -40] },
  ring: { ratio: 5.42, gain: 0.16, decay: 0.12 },
};

const REVERSED: Instrument = {
  attack: 1.1,
  release: 0.03,
  damp: 0,
  detune: 4,
  low: { midi: 57, decay: 30, partials: [0, -10, -16, -24, -30] },
  high: { midi: 81, decay: 30, partials: [0, -14, -22, -34] },
};

const BASS: Instrument = {
  attack: 0.02,
  release: 0.25,
  damp: 0.1,
  filter: { from: 420, to: 130, seconds: 0.5 },
  low: { midi: 26, decay: 2.4, partials: [0, -2, -8, -13, -19, -26] },
  high: { midi: 45, decay: 1.8, partials: [0, -6, -13, -20, -28] },
};

const REED: Instrument = {
  attack: 0.09,
  release: 0.16,
  damp: 0,
  detune: 9,
  vibrato: { hz: 5.4, cents: 7 },
  low: { midi: 50, decay: 20, partials: [0, -3, -4, -9, -8, -14, -15, -20, -22, -27] },
  high: { midi: 74, decay: 20, partials: [0, -5, -9, -14, -19, -25] },
};

const PLUCK: Instrument = {
  attack: 0.002,
  release: 0.3,
  damp: 0.05,
  pluck: 0.18,
  low: { midi: 50, decay: 0.9, partials: [0, -4, -9, -12, -18, -22, -28] },
  high: { midi: 86, decay: 0.35, partials: [0, -10, -17, -26] },
};

export const PARTS = {
  pad: { instrument: PAD, touch: STEADY, pan: 0, wide: 0.7, send: 0.3, gain: 0.07 },
  strings: { instrument: STRINGS, touch: STEADY, pan: -0.25, wide: 0.5, send: 0.35, gain: 0.05 },
  lowStrings: { instrument: STRINGS, touch: STEADY, pan: 0.3, wide: 0.3, send: 0.35, gain: 0.06 },
  musicBox: { instrument: MUSIC_BOX, touch: { ...STEADY, timing: 0.012 }, pan: 0.15, wide: 0.3, send: 0.4, gain: 0.13 },
  reversed: { instrument: REVERSED, touch: STEADY, pan: -0.1, wide: 0.4, send: 0.45, gain: 0.07 },
  bass: { instrument: BASS, touch: STEADY, pan: 0, wide: 0, send: 0.08, gain: 0.16 },
  reed: { instrument: REED, touch: { ...STEADY, timing: 0.008 }, pan: 0.2, wide: 0.15, send: 0.2, gain: 0.045 },
  pluck: { instrument: PLUCK, touch: { ...STEADY, timing: 0.007, dynamics: 0.5 }, pan: -0.3, wide: 0.3, send: 0.3, gain: 0.09 },
} satisfies Readonly<Record<string, Part>>;

export const DRUMS = {
  key: { strike: { modes: [{ hz: 1900, gain: 0.25, decay: 0.012 }, { hz: 3400, gain: 0.12, decay: 0.008 }], noise: [{ low: 1800, high: 7000, gain: 0.5, decay: 0.012 }] }, seconds: 0.12, pan: 0.1, wide: 0.4, send: 0.14, gain: 0.16 },
  carriage: { strike: { modes: [{ hz: 2350, gain: 0.5, decay: 0.55 }, { hz: 4710, gain: 0.2, decay: 0.3 }], noise: [] }, seconds: 1.4, pan: 0.35, send: 0.35, gain: 0.05 },
  joint: { strike: { modes: [{ hz: 62, gain: 0.9, decay: 0.09, fromHz: 88, glide: 0.03 }, { hz: 134, gain: 0.35, decay: 0.05 }], noise: [{ low: 90, high: 900, gain: 0.5, decay: 0.035 }, { low: 2200, high: 6000, gain: 0.09, decay: 0.02 }] }, seconds: 0.4, pan: 0, wide: 0.15, send: 0.12, gain: 0.42 },
  heart: { strike: { modes: [{ hz: 46, gain: 1, decay: 0.22, fromHz: 64, glide: 0.05 }], noise: [{ low: 60, high: 240, gain: 0.2, decay: 0.05 }] }, seconds: 0.8, pan: 0, send: 0.2, gain: 0.32 },
  drop: { strike: { modes: [{ hz: 1250, gain: 0.5, decay: 0.05, fromHz: 780, glide: 0.03 }], noise: [{ low: 2500, high: 7000, gain: 0.08, decay: 0.01 }] }, seconds: 0.25, pan: -0.2, wide: 0.9, send: 0.45, gain: 0.12 },
} satisfies Readonly<Record<string, Drum>>;

const CELLAR: Room = { seconds: 3.4, bright: 3800, gain: 0.5, blend: 0.1 };

type PartName = keyof typeof PARTS;
type DrumName = keyof typeof DRUMS;

export interface Lines {
  readonly bars: number;
  readonly gain?: number;
  readonly notes?: Partial<Readonly<Record<PartName, readonly Note[]>>>;
  readonly hits?: Partial<Readonly<Record<DrumName, readonly Hit[]>>>;
}

export function score({ bars, gain = 1.2, notes = {}, hits = {} }: Lines): Score {
  return {
    bpm: TEMPO,
    beatsPerBar: BEATS_PER_BAR,
    gain,
    room: CELLAR,
    parts: Object.fromEntries(Object.keys(notes).map((name) => [name, PARTS[name as PartName]])),
    drums: Object.fromEntries(Object.keys(hits).map((name) => [name, DRUMS[name as DrumName]])),
    sections: [{ passes: 1, bars, hiss: 0, notes: notes as Readonly<Record<string, readonly Note[]>>, hits: hits as Readonly<Record<string, readonly Hit[]>> }],
  };
}

export const later = (notes: readonly Note[], beats: number): Note[] => notes.map((note) => ({ ...note, beat: note.beat + beats }));
export const raised = (notes: readonly Note[], semitones: number): Note[] => notes.map((note) => ({ ...note, midi: note.midi + semitones }));
export const quieter = (notes: readonly Note[], share: number): Note[] => notes.map((note) => ({ ...note, gain: note.gain * share }));
export const stretched = (notes: readonly Note[], times: number): Note[] => notes.map((note) => ({ ...note, beat: note.beat * times, beats: note.beats * times }));
export const mirroredAt = (notes: readonly Note[], axis: number): Note[] => notes.map((note) => ({ ...note, midi: axis * 2 - note.midi }));
export const every = (step: number, beats: number, gain: (i: number) => number, from = 0): Hit[] =>
  Array.from({ length: Math.floor((beats - from) / step) }, (_, i) => ({ beat: from + i * step, gain: gain(i) })).filter((hit) => hit.gain > 0);
