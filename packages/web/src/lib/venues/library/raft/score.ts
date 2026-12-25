import type { Strike } from "../../../audio/dsp.ts";
import type { Note } from "../../../audio/perform.ts";
import type { Drum, Hit, Instrument, Part, Score } from "../../../audio/score.ts";
import { BEATS_PER_BAR, TEMPO } from "../../../underneath/motif.ts";

const HAND = { timing: 0.012, dynamics: 0.14, strum: 0.012, lazy: 0.015, skip: 0 } as const;
const OPEN_AIR = { seconds: 1.3, bright: 3200, gain: 0.25 } as const;
const BARS = 8;

const BANJO: Instrument = {
  attack: 0.002,
  release: 0.12,
  damp: 0.4,
  low: { midi: 43, decay: 1.5, partials: [0, -4, -7, -12, -15, -20, -24] },
  high: { midi: 79, decay: 0.55, partials: [0, -7, -13, -22, -30] },
  pluck: 0.02,
  detune: 2,
};
const FIDDLE: Instrument = {
  attack: 0.06,
  release: 0.14,
  damp: 0.05,
  low: { midi: 55, decay: 40, partials: [-4, -6, -9, -11, -16, -20, -25] },
  high: { midi: 88, decay: 40, partials: [-6, -11, -17, -24, -32] },
  detune: 3,
  vibrato: { hz: 5.6, cents: 13 },
};
const CHIRP: Strike = {
  modes: [{ hz: 4350, gain: 0.05, decay: 0.022 }, { hz: 4710, gain: 0.03, decay: 0.018 }],
  noise: [],
};
const CROAK: Strike = {
  modes: [{ hz: 210, gain: 0.08, decay: 0.05 }, { hz: 430, gain: 0.05, decay: 0.035 }],
  noise: [{ low: 180, high: 700, gain: 0.05, decay: 0.04 }],
};

const part = (instrument: Instrument, gain: number, pan: number, send: number): Part => ({ instrument, touch: HAND, pan, wide: 0.25, send, gain });
const drum = (strike: Strike, pan: number, gain: number): Drum => ({ strike, seconds: 0.2, pan, wide: 0.6, send: 0.3, gain });
const score = (parts: Score["parts"], notes: Readonly<Record<string, readonly Note[]>>, drums: Score["drums"] = {}, hits: Readonly<Record<string, readonly Hit[]>> = {}): Score => ({
  bpm: TEMPO,
  beatsPerBar: BEATS_PER_BAR,
  gain: 0.7,
  room: OPEN_AIR,
  parts,
  drums,
  sections: [{ passes: 1, bars: BARS, notes, hits, hiss: 0 }],
});

const CHORDS = [[43, 59, 62, 67], [43, 59, 62, 67], [48, 60, 64, 67], [43, 59, 62, 67], [40, 59, 64, 67], [48, 60, 64, 67], [50, 57, 62, 66], [43, 59, 62, 67]] as const;
const ROLL = [0, 2, 3, 1, 2, 3, 1, 3] as const;
const PICKED: Note[] = CHORDS.flatMap((chord, bar) =>
  ROLL.flatMap((string, i) => (bar % 4 === 3 && i > 4 ? [] : [{ beat: bar * BEATS_PER_BAR + i / 2, midi: chord[string]!, beats: 0.9, gain: i % 4 === 0 ? 0.75 : 0.45 }])),
);
const REEL: Note[] = ([
  [0, 74, 1], [1, 71, 0.5], [1.5, 74, 0.5], [2, 79, 1.5], [3.5, 76, 0.5], [4, 74, 1], [5, 71, 1], [6, 69, 0.5], [6.5, 71, 0.5], [7, 67, 1],
  [8, 72, 1], [9, 76, 1], [10, 79, 0.5], [10.5, 78, 0.5], [11, 76, 1], [12, 74, 3], [16, 76, 1], [17, 74, 0.5], [17.5, 71, 0.5], [18, 67, 1.5], [19.5, 69, 0.5],
  [20, 72, 1], [21, 71, 1], [22, 69, 1], [23, 67, 1], [24, 66, 1.5], [25.5, 67, 0.5], [26, 69, 1], [27, 74, 1], [28, 71, 0.5], [28.5, 69, 0.5], [29, 67, 2.6],
] as const).map(([beat, midi, beats]) => ({ beat, midi, beats: beats * 0.96, gain: 0.7 }));

const CRICKETS: Hit[] = Array.from({ length: BARS * 2 }, (_, i) => i * 2).flatMap((beat) => [0, 0.09, 0.18, 0.27, 0.36].map((late, i) => ({ beat: beat + late + (beat % 3) * 0.07, gain: 0.5 + i * 0.1 })));
const FROGS: Hit[] = [3, 3.3, 11.5, 19, 19.3, 19.6, 27.5].map((beat) => ({ beat, gain: 0.7 }));

export const VOICES = {
  night: score({}, {}, { crickets: drum(CHIRP, -0.5, 0.35), frogs: drum(CROAK, 0.6, 0.4) }, { crickets: CRICKETS, frogs: FROGS }),
  banjo: score({ banjo: part(BANJO, 0.3, 0.15, 0.25) }, { banjo: PICKED }),
  fiddle: score({ fiddle: part(FIDDLE, 0.3, 0.6, 0.5) }, { fiddle: REEL }),
} as const;
