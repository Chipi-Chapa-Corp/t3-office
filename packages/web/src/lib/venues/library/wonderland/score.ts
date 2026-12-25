import type { Note } from "../../../audio/perform.ts";
import type { Instrument, Part, Score } from "../../../audio/score.ts";
import { TEMPO } from "../../../underneath/motif.ts";

const CLOCKWORK = { timing: 0.004, dynamics: 0.08, strum: 0, lazy: 0, skip: 0 } as const;
const BARS = 8;
const BEATS = 3;

const CELESTA: Instrument = {
  attack: 0.002,
  release: 0.3,
  damp: 0.6,
  low: { midi: 60, decay: 1.8, partials: [0, -22, -14, -30] },
  high: { midi: 96, decay: 0.8, partials: [0, -26, -20, -40] },
  stretch: 0.0004,
};
const BASSOON: Instrument = {
  attack: 0.03,
  release: 0.09,
  damp: 0.05,
  low: { midi: 36, decay: 30, partials: [-9, -4, -5, -9, -14, -20, -26] },
  high: { midi: 65, decay: 30, partials: [-3, -6, -13, -22, -30] },
};
const FLUTE: Instrument = {
  attack: 0.05,
  release: 0.12,
  damp: 0.05,
  low: { midi: 60, decay: 40, partials: [0, -12, -18, -28] },
  high: { midi: 93, decay: 40, partials: [0, -18, -30] },
  vibrato: { hz: 5, cents: 9 },
  air: { low: 1800, high: 6000, gain: 0.02 },
};

const part = (instrument: Instrument, gain: number, pan: number): Part => ({ instrument, touch: CLOCKWORK, pan, wide: 0.2, send: 0.35, gain });
const score = (parts: Score["parts"], notes: Readonly<Record<string, readonly Note[]>>): Score => ({
  bpm: TEMPO * 1.5,
  beatsPerBar: BEATS,
  gain: 0.7,
  room: { seconds: 1.6, bright: 3600, gain: 0.35 },
  parts,
  drums: {},
  sections: [{ passes: 1, bars: BARS, notes, hits: {}, hiss: 0 }],
});
const tune = (line: readonly (readonly [beat: number, midi: number, beats: number])[], gain: number): Note[] => line.map(([beat, midi, beats]) => ({ beat, midi, beats, gain }));

const WALTZ = [[41, 57, 60], [41, 57, 60], [43, 58, 62], [48, 58, 64], [46, 58, 62], [45, 57, 60], [43, 58, 64], [41, 57, 60]] as const;
const TURNING = tune([
  [0, 72, 1], [1, 77, 1], [2, 76, 1], [3, 77, 2], [5, 81, 1], [6, 79, 1], [7, 74, 1], [8, 77, 1], [9, 76, 2.8],
  [12, 74, 1], [13, 82, 1], [14, 81, 1], [15, 81, 1], [16, 77, 1], [17, 72, 1], [18, 74, 1], [19, 73, 1], [20, 76, 1], [21, 77, 2.8],
], 0.6);

export const VOICES = {
  hall: score({ tune: part(CELESTA, 0.3, 0.2), chords: part(CELESTA, 0.16, -0.2), bass: part(BASSOON, 0.16, -0.35) }, {
    tune: TURNING,
    chords: WALTZ.flatMap(([, low, high], bar) => tune([[bar * BEATS + 1, low, 0.8], [bar * BEATS + 1, high, 0.8], [bar * BEATS + 2, low, 0.8], [bar * BEATS + 2, high, 0.8]], 0.5)),
    bass: WALTZ.flatMap(([root], bar) => tune([[bar * BEATS, root, 0.8]], 0.8)),
  }),
  garden: score({ flute: part(FLUTE, 0.2, 0.3), chords: part(CELESTA, 0.12, -0.2) }, {
    flute: TURNING.map((note) => ({ ...note, midi: note.midi + 12, beats: note.beats * 0.96 })),
    chords: WALTZ.flatMap(([, low, high], bar) => tune([[bar * BEATS, low + 12, 1], [bar * BEATS + 1.5, high + 12, 1]], 0.5)),
  }),
} as const;
