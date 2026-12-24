import type { Note } from "../audio/perform.ts";

export const TEMPO = 96;
export const BEATS_PER_BAR = 4;

const [D, F, E, A] = [50, 53, 52, 45] as const;
export const THE_STONE = D - 12;

const line = (pitches: readonly number[]): Note[] => pitches.map((midi, i) => ({ beat: 4 + i * 3, midi, beats: i === pitches.length - 1 ? 3 : 2.75, gain: 0.8 }));

export const KNOCKS: readonly Note[] = [0, 0.75, 1.5].map((beat) => ({ beat, midi: THE_STONE, beats: 0.4, gain: 1 }));
export const QUESTION: readonly Note[] = line([D, F, E, A]);
export const ANSWER: readonly Note[] = line([A, E, F, D]);
