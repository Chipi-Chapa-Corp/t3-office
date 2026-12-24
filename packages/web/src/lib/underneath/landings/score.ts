import type { Score } from "../../audio/score.ts";
import { QUESTION, THE_STONE } from "../motif.ts";
import { BREATH, held, part, PIPE, score, TYPING } from "../pipes.ts";
import { RIGHT_ANSWERS } from "./descent.ts";

const LADDER = [...QUESTION.map(({ midi }) => midi), ...QUESTION.map(({ midi }) => midi + 12)].slice(0, RIGHT_ANSWERS);

export const VOICES: Readonly<Record<string, Score>> = {
  hum: score({ pipe: part(PIPE, 0.5, 0.2) }, { pipe: held(THE_STONE - 12) }),
  ...Object.fromEntries(LADDER.map((midi, i) => [`tone_${i}`, score({ pipe: part(PIPE, 0.2, 0.5) }, { pipe: held(midi) })])),
  typing: TYPING,
  choir: score({ men: part(BREATH, 0.32, 0.8), depth: part(PIPE, 0.4, 0.6) }, { men: QUESTION, depth: held(THE_STONE) }),
};
