import type { Note } from "../audio/perform.ts";

export const PULSE = 72;

export const THE_STONE = 38;
export const KNOCKS = [57, 58, 57] as const;
export const GROUND = 50;

export const MOTIF: readonly Note[] = [
  { beat: 0, midi: KNOCKS[0], beats: 0.5, gain: 0.8 },
  { beat: 0.5, midi: KNOCKS[1], beats: 0.5, gain: 0.7 },
  { beat: 1, midi: KNOCKS[2], beats: 1, gain: 0.9 },
  { beat: 2, midi: GROUND, beats: 6, gain: 1 },
];
