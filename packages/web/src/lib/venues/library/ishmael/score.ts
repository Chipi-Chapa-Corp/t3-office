import type { Note } from "../../../audio/perform.ts";
import type { Instrument, Part, Score } from "../../../audio/score.ts";
import { BEATS_PER_BAR, TEMPO } from "../../../underneath/motif.ts";

const LOOSE = { timing: 0.02, dynamics: 0.12, strum: 0.01, lazy: 0.02, skip: 0 } as const;
const OPEN_SEA = { seconds: 2.6, bright: 2600, gain: 0.45 } as const;
const BARS = 8;

const CONCERTINA: Instrument = {
  attack: 0.07,
  release: 0.18,
  damp: 0.05,
  low: { midi: 48, decay: 50, partials: [-6, -8, -10, -16, -18, -26, -30] },
  high: { midi: 84, decay: 50, partials: [-8, -14, -18, -28, -34, -44, -50] },
  detune: 7,
  vibrato: { hz: 5.2, cents: 5 },
  air: { low: 900, high: 3800, gain: 0.03 },
};
const WHALE: Instrument = {
  attack: 1.4,
  release: 2.2,
  damp: 0.05,
  low: { midi: 26, decay: 60, partials: [-3, -7, -16, -20, -30] },
  high: { midi: 74, decay: 60, partials: [-4, -14, -24, -34, -46] },
  glide: 0.9,
  vibrato: { hz: 0.7, cents: 28 },
};

const part = (instrument: Instrument, gain: number, pan: number, send: number): Part => ({ instrument, touch: LOOSE, pan, wide: 0.3, send, gain });
const score = (parts: Score["parts"], notes: Readonly<Record<string, readonly Note[]>>): Score => ({
  bpm: TEMPO,
  beatsPerBar: BEATS_PER_BAR,
  gain: 0.7,
  room: OPEN_SEA,
  parts,
  drums: {},
  sections: [{ passes: 1, bars: BARS, notes, hits: {}, hiss: 0 }],
});
const tune = (line: readonly (readonly [beat: number, midi: number, beats: number])[], gain: number): Note[] => line.map(([beat, midi, beats]) => ({ beat, midi, beats, gain }));

const AIR = tune([
  [0, 62, 1.8], [2, 65, 0.9], [3, 67, 0.9], [4, 69, 2.7], [7, 67, 0.9], [8, 65, 1.8], [10, 64, 0.9], [11, 60, 0.9], [12, 62, 3.4],
  [16, 69, 1.8], [18, 72, 0.9], [19, 71, 0.9], [20, 69, 1.8], [22, 65, 1.8], [24, 67, 0.9], [25, 65, 0.9], [26, 64, 0.9], [27, 60, 0.9], [28, 62, 3.6],
], 0.7);
const UNDER = [[50, 57], [53, 57], [48, 55], [50, 57], [53, 60], [50, 57], [48, 52], [50, 57]].flatMap((chord, bar) => tune(chord.map((midi) => [bar * BEATS_PER_BAR, midi, 3.7] as const), 0.4));

export const VOICES = {
  watch: score({ air: part(CONCERTINA, 0.24, -0.3, 0.4), under: part(CONCERTINA, 0.14, -0.3, 0.4) }, { air: AIR, under: UNDER }),
  whale: score({ song: part(WHALE, 0.5, 0, 0.8), low: part(WHALE, 0.5, 0, 0.5) }, {
    song: tune([[0, 50, 5], [6, 57, 3], [10, 53, 5], [17, 62, 6], [24, 57, 2.5], [27, 50, 4.5]], 0.9),
    low: tune([[0, 26, 15], [16, 29, 7], [24, 26, 7.5]], 0.8),
  }),
} as const;
