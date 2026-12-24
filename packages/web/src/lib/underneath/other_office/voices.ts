import type { Note } from "../../audio/perform.ts";
import { every, later, quieter, raised, score } from "../instruments.ts";
import { ANSWER, THE_STONE } from "../motif.ts";

const BARS = 8;
const BEATS = BARS * 4;
const [FIFTH, OCTAVE] = [7, 12] as const;
const TYPING = [1, 0, 0.6, 0.5, 0, 0.7, 0.4, 0, 0.9, 0.5, 0, 0.6, 0.5, 0, 0.8, 0] as const;

const theme = later(ANSWER, -4);
const turn: readonly Note[] = [
  { beat: 0, midi: 58, beats: 2.75, gain: 0.7 },
  { beat: 3, midi: 57, beats: 2.75, gain: 0.65 },
  { beat: 6, midi: 53, beats: 2.75, gain: 0.6 },
  { beat: 9, midi: 52, beats: 1.4, gain: 0.55 },
  { beat: 10.5, midi: 50, beats: 5, gain: 0.7 },
];
const melody = [...theme, ...later(turn, 16)];

const hold = (midi: number, beat: number, beats: number, gain = 0.8): Note => ({ midi, beat, beats, gain });

export const VOICES = {
  drone: score({ bars: BARS, notes: { pad: [hold(THE_STONE, 0, 32), hold(THE_STONE + FIFTH, 0, 16, 0.5), hold(THE_STONE + 8, 16, 8, 0.45), hold(THE_STONE + FIFTH, 24, 8, 0.5)] }, hits: { heart: every(4, BEATS, () => 0.5) } }),
  clockwork: score({ bars: BARS, hits: { key: every(0.5, BEATS, (i) => TYPING[i % TYPING.length]!), carriage: [{ beat: 15.5, gain: 0.8 }, { beat: 31.5, gain: 1 }] } }),
  answer: score({ bars: BARS, notes: { reversed: raised(melody, OCTAVE), musicBox: quieter(raised(melody, OCTAVE * 2), 0.5) } }),
  canon: score({ bars: BARS, notes: { lowStrings: later(melody, 16).map((note) => ({ ...note, beat: note.beat % BEATS })), bass: every(4, BEATS, () => 0.6).map(({ beat }, bar) => hold([26, 26, 33, 26, 34, 29, 33, 26][bar]!, beat, 3.4)) } }),
  home: score({ bars: BARS, notes: { strings: [hold(62, 0, 15.5), hold(65, 0, 15.5, 0.7), hold(69, 0, 15.5, 0.7), hold(76, 4, 11.5, 0.5), hold(58, 16, 7.5), hold(65, 16, 7.5, 0.7), hold(74, 16, 7.5, 0.6), hold(57, 24, 7.5), hold(64, 24, 7.5, 0.7), hold(69, 24, 7.5, 0.7)], pluck: every(1, BEATS, (i) => 0.35 + (i % 4 === 0 ? 0.3 : 0)).map(({ beat, gain }, i) => hold([62, 65, 64, 57][i % 4]! + (i % 8 < 4 ? OCTAVE : 0), beat, 0.9, gain)) } }),
} as const;
