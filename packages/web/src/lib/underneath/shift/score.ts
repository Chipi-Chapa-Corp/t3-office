import type { Drum, Hit, Score } from "../../audio/score.ts";
import { THE_STONE } from "../motif.ts";
import { BEATS, held, part, PIPE, score, TYPING } from "../pipes.ts";

const TICK: Drum = { strike: { modes: [{ hz: 2900, gain: 0.3, decay: 0.012 }, { hz: 1100, gain: 0.2, decay: 0.018 }], noise: [] }, seconds: 0.1, pan: -0.2, send: 0.1, gain: 0.2 };
const COG: Drum = { strike: { modes: [{ hz: 190, gain: 0.7, decay: 0.05, fromHz: 260, glide: 0.02 }], noise: [{ low: 300, high: 1600, gain: 0.2, decay: 0.02 }] }, seconds: 0.25, pan: 0.2, send: 0.15, gain: 0.24 };
const STEP: Drum = { strike: { modes: [{ hz: 58, gain: 1, decay: 0.12, fromHz: 84, glide: 0.04 }], noise: [{ low: 80, high: 500, gain: 0.35, decay: 0.05 }] }, seconds: 0.4, pan: 0, send: 0.3, gain: 0.5 };
const every = (step: number, from: number, gain: (i: number) => number): Hit[] => Array.from({ length: Math.floor((BEATS - from) / step) }, (_, i) => ({ beat: from + i * step, gain: gain(i) }));

export const VOICES = {
  hum: score({ pipe: part(PIPE, 0.4, 0.15) }, { pipe: held(THE_STONE - 12) }),
  typing: TYPING,
  clock: score({}, {}, { tick: TICK }, { tick: every(0.5, 0, (i) => (i % 2 ? 0.4 : 1)) }),
  works: score({}, {}, { cog: COG }, { cog: every(1, 0.5, (i) => (i % 4 === 3 ? 1 : 0.5)) }),
  steps: score({}, {}, { step: STEP }, { step: every(1, 0, () => 1) }),
} satisfies Readonly<Record<string, Score>>;
