import type { Note } from "../../../../audio/perform.ts";
import type { Instrument, Part, Score } from "../../../../audio/score.ts";

const BPM = 100;
const CHORDS = [[45, 52, 57, 60, 64], [41, 48, 57, 60, 65], [48, 55, 60, 64, 67], [43, 50, 59, 62, 67]] as const;
const LOOSE = { timing: 0.008, dynamics: 0.1, strum: 0.03, lazy: 0, skip: 0 } as const;
const INSIDE = { seconds: 3.4, bright: 3000, gain: 0.6 } as const;

const MAINS: Instrument = {
  attack: 1.6, release: 2, damp: 0.05,
  low: { midi: 33, decay: 60, partials: [0, -5, -16, -18, -28, -30] },
  high: { midi: 70, decay: 60, partials: [0, -14, -24, -30, -40, -46] },
  detune: 5,
};
const PAD: Instrument = {
  attack: 0.7, release: 1.4, damp: 0.08,
  low: { midi: 45, decay: 30, partials: [0, -7, -10, -15, -18, -23] },
  high: { midi: 84, decay: 24, partials: [0, -12, -20, -28, -36, -42] },
  detune: 13,
  filter: { from: 500, to: 2600, seconds: 2.4, resonance: 1.4 },
};
const WORN_TAPE: Instrument = {
  attack: 0.02, release: 0.5, damp: 0.4,
  low: { midi: 57, decay: 3.4, partials: [0, -14, -22, -26, -38, -44] },
  high: { midi: 93, decay: 1.6, partials: [0, -20, -30, -40, -50, -56] },
  vibrato: { hz: 0.9, cents: 14 },
};
const PLUCK: Instrument = {
  attack: 0.002, release: 0.2, damp: 0.7,
  low: { midi: 57, decay: 1.1, partials: [0, -5, -9, -13, -17, -21] },
  high: { midi: 93, decay: 0.5, partials: [0, -9, -16, -24, -30, -38] },
  filter: { from: 3200, to: 700, seconds: 0.24, resonance: 2 },
};

const part = (instrument: Instrument, gain: number, pan: number, send: number): Part => ({ instrument, touch: LOOSE, pan, wide: 0.4, send, gain });
const eachBar = (draw: (chord: (typeof CHORDS)[number], bar: number) => readonly Note[]): Note[] => CHORDS.flatMap((chord, bar) => draw(chord, bar).map((note) => ({ ...note, beat: note.beat + bar * 4 })));
const score = (parts: Score["parts"], notes: Readonly<Record<string, readonly Note[]>>): Score => ({ bpm: BPM, beatsPerBar: 4, gain: 0.8, room: INSIDE, parts, drums: {}, sections: [{ passes: 1, bars: CHORDS.length, notes, hits: {}, hiss: 0 }] });
const line = (tune: readonly (readonly [beat: number, midi: number, beats: number])[], gain: number): Note[] => tune.map(([beat, midi, beats]) => ({ beat, midi, beats, gain }));

const CALL = line([[0, 76, 1], [1.5, 72, 0.5], [2, 69, 1.5], [4, 77, 1], [5.5, 72, 0.5], [6, 69, 1.5], [8, 79, 1], [9.5, 76, 0.5], [10, 72, 1.5], [12, 74, 1], [13.5, 71, 0.5], [14, 67, 1.5]], 0.6);
const LATE = CALL.map((note) => ({ ...note, beat: (note.beat + 0.5) % 16, midi: note.midi + 12, gain: 0.4 }));
const TOGETHER = CALL.map((note) => ({ ...note, midi: note.midi - 9 + (note.midi % 12 === 0 ? 1 : 0), gain: 0.45 }));

export const VOICES = {
  mains: score({ mains: part(MAINS, 0.24, 0, 0.3) }, { mains: eachBar(() => [33, 45].map((midi) => ({ beat: 0, midi, beats: 4, gain: 0.6 }))) }),
  wave: score({ pad: part(PAD, 0.15, 0, 0.6) }, { pad: eachBar((chord) => chord.slice(1).map((midi) => ({ beat: 0, midi, beats: 3.8, gain: 0.6 }))) }),
  tape: score({ tape: part(WORN_TAPE, 0.16, -0.3, 0.7) }, { tape: [...CALL, ...LATE] }),
  together: score({ lead: part(PLUCK, 0.16, -0.2, 0.5), other: part(PLUCK, 0.15, 0.25, 0.5), pad: part(PAD, 0.12, 0, 0.6) }, { lead: CALL, other: TOGETHER, pad: eachBar((chord) => chord.map((midi) => ({ beat: 0, midi, beats: 3.8, gain: 0.55 }))) }),
} satisfies Readonly<Record<string, Score>>;
