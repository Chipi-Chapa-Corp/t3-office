import type { Note } from "../../audio/perform.ts";
import { every, later, mirroredAt, quieter, raised, score, stretched } from "../instruments.ts";
import { ANSWER, QUESTION, THE_STONE } from "../motif.ts";

const BARS = 8;
const BEATS = BARS * 4;
const [FIFTH, OCTAVE] = [7, 12] as const;
const hold = (midi: number, beat: number, beats: number, gain = 0.7): Note => ({ midi, beat, beats, gain });
const ask = later(QUESTION, -4);
const reply = later(ANSWER, -4);
const JOINTS = [1, 0.75, 0, 0, 0, 0, 0, 0, 0.85, 0.6, 0, 0, 0, 0, 0, 0] as const;
const WALKING = [38, 45, 41, 45, 38, 45, 40, 33] as const;
const ROOTS = [38, 34, 29, 33, 38, 31, 34, 33] as const;
const DROPS = [74, 81, 77, 76, 86, 81, 77, 69] as const;

const twice = (notes: readonly Note[]): Note[] => [...notes, ...later(notes, 16)];

export const VOICES = {
  wheels: score({ bars: BARS, hits: { joint: every(0.25, BEATS, (i) => JOINTS[i % JOINTS.length]!), heart: every(4, BEATS, () => 0.3) } }),
  bench: score({ bars: BARS, notes: { bass: every(1, BEATS, () => 0.6).map(({ beat }, i) => hold(WALKING[i % 8]! - (i >= 24 ? 5 : 0), beat, 0.85, i % 4 === 0 ? 0.8 : 0.55)), reed: quieter([...later(ask, 0), ...later(reply, 16)], 0.9) } }),
  rain: score({ bars: BARS, notes: { pluck: every(0.75, BEATS, (i) => 0.3 + ((i * 7) % 5) * 0.09).map(({ beat, gain }, i) => hold(DROPS[(i * 3) % 8]!, beat, 0.7, gain)) }, hits: { drop: every(0.375, BEATS, (i) => ((i * 13) % 7) / 9) } }),
  field: score({ bars: BARS, notes: { strings: twice(raised(ask, OCTAVE)), lowStrings: ROOTS.map((root, bar) => hold(root + OCTAVE, bar * 4, 3.8, 0.6)), pad: ROOTS.map((root, bar) => hold(root + OCTAVE + FIFTH, bar * 4, 4, 0.4)) } }),
  long: score({ bars: BARS, notes: { lowStrings: stretched(ask, 2.6).map((note) => ({ ...note, midi: note.midi - OCTAVE, beats: Math.min(note.beats, BEATS - note.beat) })), pad: [hold(THE_STONE, 0, 31.5, 0.8)] } }),
  kitchen: score({ bars: BARS, notes: { pad: [hold(46, 0, 31.8, 0.5), hold(53.07, 0, 31.8, 0.35), hold(57.9, 0, 31.8, 0.2)], musicBox: [hold(86, 7, 1, 0.3), hold(85, 15, 1, 0.3), hold(86, 23, 1, 0.3), hold(81, 30.5, 1.4, 0.45)] } }),
  ceiling: score({ bars: BARS, notes: { reversed: twice(raised(mirroredAt(ask, 50), OCTAVE * 2)), musicBox: quieter(later(raised(mirroredAt(ask, 50), OCTAVE * 2), 16), 0.7) } }),
  model: score({ bars: BARS, notes: { musicBox: [...every(0.5, BEATS, (i) => 0.24 + (i % 8 === 0 ? 0.2 : 0)).map(({ beat, gain }, i) => hold([74, 81, 77, 81, 76, 81, 77, 69][i % 8]!, beat, 0.5, gain)), ...raised(ask, OCTAVE * 2), ...later(raised(reply, OCTAVE * 2), 16)] } }),
  brass: score({ bars: BARS, notes: { reed: twice([hold(50, 0, 3.5, 1), hold(53, 0, 3.5, 0.8), hold(57, 0, 3.5, 0.8), hold(46, 6, 1.6, 0.9), hold(53, 6, 1.6, 0.8), hold(45, 8, 6, 1), hold(52, 8, 6, 0.8), hold(57, 8, 6, 0.8)]), strings: twice(raised(ask, OCTAVE)) } }),
} as const;
