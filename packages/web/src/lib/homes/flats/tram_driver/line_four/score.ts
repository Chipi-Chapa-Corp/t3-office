import type { Note } from "../../../../audio/perform.ts";
import type { Instrument, Part, Score } from "../../../../audio/score.ts";
import { BEATS_PER_BAR, TEMPO } from "../../../../underneath/motif.ts";

const HARMONY = [[50, 57, 65], [48, 55, 64], [46, 53, 62], [45, 57, 61], [43, 55, 58], [50, 57, 65], [45, 52, 61], [50, 57, 62]] as const;
const LOOSE = { timing: 0.012, dynamics: 0.14, strum: 0.02, lazy: 0, skip: 0 } as const;
const HOLLOW_WALL = { seconds: 2.2, bright: 3600, gain: 0.55 } as const;

const REEDS: Instrument = {
  attack: 0.09,
  release: 0.18,
  damp: 0.1,
  low: { midi: 48, decay: 30, partials: [-4, -8, -9, -16, -18, -24] },
  high: { midi: 88, decay: 30, partials: [-3, -14, -18, -28, -34, -42] },
  detune: 9,
  vibrato: { hz: 5.2, cents: 5 },
};
const COMB: Instrument = {
  attack: 0.001,
  release: 0.4,
  damp: 0.8,
  low: { midi: 60, decay: 1.6, partials: [0, -30, -38, -24, -48, -40] },
  high: { midi: 100, decay: 0.5, partials: [0, -38, -46, -32, -60, -50] },
  ring: { ratio: 5.4, gain: 0.04, decay: 0.07 },
};
const RUBBER_BAND: Instrument = {
  attack: 0.002,
  release: 0.1,
  damp: 1,
  low: { midi: 36, decay: 0.7, partials: [0, -8, -15, -22, -30, -36] },
  high: { midi: 64, decay: 0.28, partials: [0, -12, -20, -30, -38, -46] },
};
const DRAUGHT: Instrument = {
  attack: 1.4,
  release: 1.8,
  damp: 0.05,
  low: { midi: 38, decay: 40, partials: [-2, -14, -22, -30, -38, -46] },
  high: { midi: 80, decay: 40, partials: [-6, -22, -32, -42, -52, -60] },
  detune: 7,
};

const part = (instrument: Instrument, gain: number, pan: number, send: number): Part => ({ instrument, touch: LOOSE, pan, wide: 0.3, send, gain });
const eachBar = (draw: (chord: (typeof HARMONY)[number], bar: number) => readonly Note[]): Note[] => HARMONY.flatMap((chord, bar) => draw(chord, bar).map((note) => ({ ...note, beat: note.beat + bar * BEATS_PER_BAR })));
const score = (parts: Score["parts"], notes: Readonly<Record<string, readonly Note[]>>): Score => ({ bpm: TEMPO, beatsPerBar: BEATS_PER_BAR, gain: 0.8, room: HOLLOW_WALL, parts, drums: {}, sections: [{ passes: 1, bars: HARMONY.length, notes, hits: {}, hiss: 0 }] });
const line = (tune: readonly (readonly [beat: number, midi: number, beats: number])[], gain: number): Note[] => tune.map(([beat, midi, beats]) => ({ beat, midi, beats, gain }));

const TUNE = line([
  [0, 74, 1.5], [1.5, 77, 0.5], [2, 76, 1], [3, 74, 1], [4, 72, 2.5], [7, 67, 1],
  [8, 70, 1.5], [9.5, 74, 0.5], [10, 72, 1], [11, 70, 1], [12, 69, 3], [15, 64, 1],
  [16, 67, 1.5], [17.5, 70, 0.5], [18, 69, 1], [19, 67, 1], [20, 65, 2], [22, 69, 2],
  [24, 67, 1], [25, 64, 1], [26, 61, 1], [27, 64, 1], [28, 62, 3.5],
], 0.7);
const ANSWER = line([
  [2, 81, 1.5], [6, 79, 1.5], [10, 77, 1.5], [14, 76, 1.5], [18, 74, 1.5], [22, 77, 1.5], [25, 76, 1], [27, 73, 1], [28, 74, 3.5],
], 0.6);

export const VOICES = {
  wall: score({ air: part(DRAUGHT, 0.24, 0, 0.7) }, { air: eachBar((chord) => chord.map((midi) => ({ beat: 0, midi, beats: 4, gain: 0.6 }))) }),
  wheels: score({ band: part(RUBBER_BAND, 0.4, -0.15, 0.2) }, { band: eachBar(([root, middle, top]) => [[0, root - 12], [1, middle], [1.5, top], [2, middle - 12], [3, top], [3.5, middle]].map(([beat, midi]) => ({ beat: beat!, midi: midi!, beats: 0.5, gain: 0.7 }))) }),
  tune: score({ reeds: part(REEDS, 0.13, 0.2, 0.5) }, { reeds: TUNE }),
  passengers: score({ comb: part(COMB, 0.2, -0.3, 0.6) }, { comb: eachBar((chord, bar) => [0.5, 1.5, 2.5, 3].map((beat, i) => ({ beat, midi: chord[(i + bar) % 3]! + 24, beats: 0.6, gain: 0.5 }))) }),
  someone: score({ reeds: part(REEDS, 0.1, -0.35, 0.7) }, { reeds: ANSWER }),
} satisfies Readonly<Record<string, Score>>;
