import type { Drum, Hit, Note, Score } from "../../audio/score.ts";
import { ANSWER, QUESTION, THE_STONE } from "../motif.ts";
import { BEATS, held, part, PIPE, score } from "../pipes.ts";

const TINE: Drum = { strike: { modes: [{ hz: 2093, gain: 0.5, decay: 0.05 }, { hz: 5400, gain: 0.12, decay: 0.02 }], noise: [] }, seconds: 0.2, pan: 0.3, send: 0.5, gain: 0.16 };
const PAWL: Drum = { strike: { modes: [{ hz: 310, gain: 0.7, decay: 0.03, fromHz: 420, glide: 0.01 }], noise: [{ low: 600, high: 2600, gain: 0.3, decay: 0.015 }] }, seconds: 0.15, pan: -0.1, send: 0.3, gain: 0.5 };
const raised = (notes: readonly Note[], from: number, up: number): Note[] => notes.map((note) => ({ ...note, beat: from + note.beat, midi: note.midi + up, beats: 1.6 }));
const every = (step: number, from: number, gain: number): Hit[] => Array.from({ length: Math.floor((BEATS - from) / step) }, (_, i) => ({ beat: from + i * step, gain }));

export const VOICES = {
  hum: score({ pipe: part(PIPE, 0.3, -0.2) }, { pipe: held(THE_STONE) }),
  box: score({ pipe: part(PIPE, 0.22, 0.2) }, { pipe: [...raised(QUESTION, 0, 36), ...raised(ANSWER, BEATS / 2, 36)].filter(({ beat }) => beat < BEATS - 2) }, { tine: TINE }, { tine: every(1.5, 0, 0.5) }),
  pawl: score({}, {}, { pawl: PAWL }, { pawl: every(0.25, 0, 1) }),
} satisfies Readonly<Record<string, Score>>;
