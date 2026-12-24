import { type Strike, SAMPLE_RATE } from "./dsp.ts";
import type { Note, Touch } from "./perform.ts";

export interface Instrument {
  readonly attack: number;
  readonly release: number;
  readonly damp: number;
  readonly low: Register;
  readonly high: Register;
  readonly ring?: { readonly ratio: number; readonly gain: number; readonly decay: number };
  readonly pluck?: number;
  readonly detune?: number;
  readonly isSynced?: boolean;
  readonly phase?: number;
  readonly cents?: number;
  readonly stretch?: number;
  readonly vibrato?: { readonly hz: number; readonly cents: number };
  readonly glide?: number;
  readonly air?: { readonly low: number; readonly high: number; readonly gain: number; readonly decay?: number };
  readonly filter?: Filter;
}

export interface Filter {
  readonly from: number;
  readonly to: number;
  readonly seconds: number;
  readonly resonance?: number;
}

export interface Register {
  readonly midi: number;
  readonly decay: number;
  readonly partials: readonly number[];
}

export interface Part {
  readonly instrument: Instrument;
  readonly touch: Touch;
  readonly pan: number;
  readonly wide: number;
  readonly send: number;
  readonly gain: number;
}

export interface Drum {
  readonly strike: Strike;
  readonly seconds: number;
  readonly pan: number;
  readonly wide?: number;
  readonly send: number;
  readonly gain: number;
}

export interface Hit {
  readonly beat: number;
  readonly gain: number;
}

export interface Section<Notes = readonly Note[], Hits = readonly Hit[]> {
  readonly passes: number;
  readonly bars: number;
  readonly notes: Readonly<Record<string, Notes>>;
  readonly hits: Readonly<Record<string, Hits>>;
  readonly hiss: number;
}

export interface Room {
  readonly seconds: number;
  readonly bright: number;
  readonly gain: number;
  readonly low?: number;
  readonly blend?: number;
}

export interface Score<Passage = Section> {
  readonly bpm: number;
  readonly beatsPerBar: number;
  readonly gain: number;
  readonly room: Room;
  readonly parts: Readonly<Record<string, Part>>;
  readonly drums: Readonly<Record<string, Drum>>;
  readonly sections: readonly Passage[];
}

export type PrintedScore = Score<Section<string, string>>;

export interface Timeline {
  readonly barFrames: number;
  readonly beatFrames: number;
  readonly frames: number;
}

const TICKS_PER_BEAT = 24;
const LOWEST_MIDI = 24;
const FIRST_SYMBOL = 35;
const BACKSLASH = 92;
const LONG_REST = 90;

function* readSymbols(text: string): Generator<number, undefined> {
  for (let i = 0; i < text.length; i += 1) {
    const code = text.charCodeAt(i);
    yield code - FIRST_SYMBOL - (code > BACKSLASH ? 1 : 0);
  }
}

function* readEvents(text: string, width: number): Generator<readonly number[], undefined> {
  const symbols = readSymbols(text);
  let tick = 0;
  for (const symbol of symbols) {
    tick += symbol;
    if (symbol !== LONG_REST) yield [tick, ...Array.from({ length: width }, () => symbols.next().value!)];
  }
}

const toGain = (symbol: number): number => 10 ** (-symbol / 40);

export function readNotes(text: string): Note[] {
  return Array.from(readEvents(text, 3), ([tick, pitch, length, gain]) => ({
    beat: tick! / TICKS_PER_BEAT,
    midi: LOWEST_MIDI + pitch!,
    beats: 1.08 ** length! / TICKS_PER_BEAT,
    gain: toGain(gain!),
  }));
}

export function readHits(text: string): Hit[] {
  return Array.from(readEvents(text, 1), ([tick, gain]) => ({ beat: tick! / TICKS_PER_BEAT, gain: toGain(gain!) }));
}

function mapValues<From, To>(values: Readonly<Record<string, From>>, read: (value: From) => To): Record<string, To> {
  return Object.fromEntries(Object.entries(values).map(([name, value]) => [name, read(value)]));
}

export function readScore(printed: PrintedScore): Score {
  return {
    ...printed,
    sections: printed.sections.map((section) => ({
      ...section,
      notes: mapValues(section.notes, readNotes),
      hits: mapValues(section.hits, readHits),
    })),
  };
}

export function getTimeline({ bpm, beatsPerBar, sections }: Score): Timeline {
  const bars = sections.reduce((sum, section) => sum + section.passes * section.bars, 0);
  const barFrames = Math.round((beatsPerBar * 60 * SAMPLE_RATE) / bpm);
  return { frames: bars * barFrames, barFrames, beatFrames: barFrames / beatsPerBar };
}

export function* getPasses({ sections, beatsPerBar }: Score): Generator<{ readonly section: Section; readonly beat: number; readonly pass: number }> {
  let bar = 0;
  let pass = 0;
  for (const section of sections) {
    for (let i = 0; i < section.passes; i += 1) {
      yield { section, beat: bar * beatsPerBar, pass };
      bar += section.bars;
      pass += 1;
    }
  }
}
