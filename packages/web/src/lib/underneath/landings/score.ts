import type { Drum, Hit, Instrument, Part, Score } from "../../audio/score.ts";
import { BEATS_PER_BAR, QUESTION, TEMPO, THE_STONE } from "../motif.ts";
import { RIGHT_ANSWERS } from "./descent.ts";

const BARS = 4;
const BEATS = BARS * BEATS_PER_BAR;
const STEADY = { timing: 0, dynamics: 0, strum: 0, lazy: 0, skip: 0 } as const;
const CAVERN = { seconds: 3.4, bright: 2200, gain: 0.7 } as const;

const PIPE: Instrument = {
  attack: 0.9,
  release: 1.4,
  damp: 0.05,
  low: { midi: 26, decay: 60, partials: [-4, -9, -15, -22, -26, -34] },
  high: { midi: 74, decay: 60, partials: [-6, -16, -26, -38, -46, -60] },
  detune: 5,
  vibrato: { hz: 0.4, cents: 5 },
};
const BREATH: Instrument = { ...PIPE, attack: 0.5, release: 0.8, vibrato: { hz: 4.6, cents: 14 }, air: { low: 500, high: 2400, gain: 0.05 } };

const part = (instrument: Instrument, gain: number, send: number): Part => ({ instrument, touch: STEADY, pan: 0, wide: 0.3, send, gain });
const score = (parts: Score["parts"], notes: Score["sections"][number]["notes"], drums: Score["drums"] = {}, hits: Readonly<Record<string, readonly Hit[]>> = {}): Score => ({
  bpm: TEMPO,
  beatsPerBar: BEATS_PER_BAR,
  gain: 0.8,
  room: CAVERN,
  parts,
  drums,
  sections: [{ passes: 1, bars: BARS, notes, hits, hiss: 0 }],
});

const held = (midi: number) => [{ beat: 0, midi, beats: BEATS, gain: 1 }];
const LADDER = [...QUESTION.map(({ midi }) => midi), ...QUESTION.map(({ midi }) => midi + 12)].slice(0, RIGHT_ANSWERS);

const CLACK: Drum = {
  strike: {
    modes: [{ hz: 1900, gain: 0.05, decay: 0.012 }, { hz: 640, gain: 0.05, decay: 0.02 }],
    noise: [{ low: 1500, high: 5200, gain: 0.09, decay: 0.01 }, { low: 300, high: 900, gain: 0.04, decay: 0.018 }],
  },
  seconds: 0.12,
  pan: 0,
  wide: 0.9,
  send: 0.6,
  gain: 0.5,
};
const STROKES_PER_BEAT = 4;
const REST = [7, 15] as const;
const HALL_OF_KEYS: readonly Hit[] = Array.from({ length: BEATS * STROKES_PER_BEAT }, (_, i) => i)
  .filter((stroke) => !REST.includes((stroke % 16) as (typeof REST)[number]))
  .flatMap((stroke) => [0, 0.012, 0.027, 0.041].map((late, i) => ({ beat: stroke / STROKES_PER_BEAT + late, gain: (stroke % 4 === 0 ? 1 : 0.55) * (1 - i * 0.16) })));

export const VOICES: Readonly<Record<string, Score>> = {
  hum: score({ pipe: part(PIPE, 0.5, 0.2) }, { pipe: held(THE_STONE - 12) }),
  ...Object.fromEntries(LADDER.map((midi, i) => [`tone_${i}`, score({ pipe: part(PIPE, 0.2, 0.5) }, { pipe: held(midi) })])),
  typing: score({}, {}, { keys: CLACK }, { keys: HALL_OF_KEYS }),
  choir: score({ men: part(BREATH, 0.32, 0.8), depth: part(PIPE, 0.4, 0.6) }, { men: QUESTION, depth: held(THE_STONE) }),
};
