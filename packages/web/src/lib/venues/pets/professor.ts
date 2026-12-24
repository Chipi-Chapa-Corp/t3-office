import { type Note, sinceOf } from "./clockwork.ts";

export const PITCHES = [1175, 1480, 1760, 2349] as const;
const FIRST_LETTER = 48;
const GAP = 0.12;
const LONGEST_GAP = 15;
const LONGEST_SONG = 24;
const LISTENS = 2;
const SINGS_AGAIN = 300;
const SHORTEST_SONG = 3;
const SONG = /^[0-o]{3,24}$/;

export interface Whistled {
  readonly pitch: number;
  readonly at: number;
}

export function whistle(note: Note, clock: number, pitch: number): string {
  const since = sinceOf(note, clock);
  const isGoingOn = note !== null && since < LISTENS && note.work.length < LONGEST_SONG;
  const gap = isGoingOn ? Math.min(LONGEST_GAP, Math.round(since / GAP)) : 0;
  return (isGoingOn ? note.work : "") + String.fromCharCode(FIRST_LETTER + gap * PITCHES.length + pitch);
}

export function songOf(note: Note): readonly Whistled[] {
  if (!note || !SONG.test(note.work)) return [];
  let at = 0;
  return [...note.work].map((letter, i) => {
    const code = letter.charCodeAt(0) - FIRST_LETTER;
    at += i === 0 ? 0 : Math.max(1, Math.floor(code / PITCHES.length)) * GAP;
    return { pitch: code % PITCHES.length, at };
  });
}

export const lengthOf = (song: readonly Whistled[]): number => (song.length < SHORTEST_SONG ? 0 : song.at(-1)!.at + 0.4);

export function singingAt(note: Note, clock: number): number | null {
  const since = sinceOf(note, clock) - LISTENS;
  if (since < 0) return null;
  const into = since % SINGS_AGAIN;
  return into < lengthOf(songOf(note)) ? into : null;
}
