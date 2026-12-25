import type { Drum, Score } from "../../audio/score.ts";
import { ANSWER, QUESTION, THE_STONE } from "../motif.ts";
import { BREATH, held, part, PIPE, score, TYPING } from "../pipes.ts";
import { STANDS_UNTIL, TURNS_FROM } from "./chant.ts";

const [FIFTH, OCTAVE] = [7, 12] as const;
const CARRIAGE: Drum = {
  strike: { modes: [{ hz: 2350, gain: 0.5, decay: 0.9 }, { hz: 4710, gain: 0.2, decay: 0.4 }], noise: [] },
  seconds: 2,
  pan: 0,
  wide: 0.5,
  send: 0.6,
  gain: 0.22,
};
const raised = (notes: typeof QUESTION, by: number) => notes.map((note) => ({ ...note, midi: note.midi + by }));

export const VOICES = {
  hum: score({ pipe: part(PIPE, 0.5, 0.2) }, { pipe: held(THE_STONE - OCTAVE) }),
  typing: TYPING,
  bell: score({}, {}, { bell: CARRIAGE }, { bell: [STANDS_UNTIL, TURNS_FROM].map((beat) => ({ beat, gain: 1 })) }),
  choir: score({ men: part(BREATH, 0.34, 0.8), fifths: part(BREATH, 0.14, 0.9), depth: part(PIPE, 0.4, 0.6) }, { men: QUESTION, fifths: raised(QUESTION, FIFTH), depth: held(THE_STONE) }),
  answer: score(
    { pipes: part(PIPE, 0.5, 0.7), men: part(BREATH, 0.3, 0.9), high: part(BREATH, 0.2, 0.9), depth: part(PIPE, 0.6, 0.6) },
    { pipes: ANSWER, men: raised(ANSWER, OCTAVE), high: raised(ANSWER, OCTAVE + FIFTH), depth: held(THE_STONE - OCTAVE) },
  ),
} satisfies Readonly<Record<string, Score>>;
