import {
  type Random,
  type Signal,
  type Strike,
  SAMPLE_RATE,
  addNoise,
  addStrike,
  between,
  createRandom,
  silence,
} from "./dsp.ts";

export interface Instrument {
  readonly attack: number;
  readonly release: number;
  readonly tail: number;
  readonly damping: number;
  readonly octaves: readonly { readonly decay: number; readonly partials: readonly number[] }[];
  readonly knock: readonly (readonly [gain: number, decay: number])[];
}

export interface Score {
  readonly bpm: number;
  readonly beatsPerBar: number;
  readonly bars: number;
  readonly width: number;
  readonly gain: number;
  readonly parts: readonly { readonly instrument: Instrument; readonly notes: string }[];
  readonly drums: readonly { readonly strike: Strike; readonly hits: string }[];
}

export interface ScoreNote {
  readonly tick: number;
  readonly midi: number;
  readonly ticks: number;
  readonly gain: number;
}

export interface Timeline {
  readonly barFrames: number;
  readonly tickFrames: number;
  readonly frames: number;
}

export const TICKS_PER_BEAT = 24;
const LOWEST_MIDI = 24;
const LOWEST_KNOCK_HZ = 90;
const KNOCK_TAKES = 4;
const ENVELOPE_BLOCK = 32;
const TAIL_PACE = 0.22;
const SILENT = 0.0005;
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

const toGain = (symbol: number): number => 10 ** (-symbol / 30);

export function readNotes(text: string): ScoreNote[] {
  return Array.from(readEvents(text, 3), ([tick, pitch, length, gain]) => ({
    tick: tick!,
    midi: LOWEST_MIDI + pitch!,
    ticks: 1.08 ** length!,
    gain: toGain(gain!),
  }));
}

export function readHits(text: string): { readonly tick: number; readonly gain: number }[] {
  return Array.from(readEvents(text, 1), ([tick, gain]) => ({ tick: tick!, gain: toGain(gain!) }));
}

export function getTimeline({ bpm, beatsPerBar, bars }: Score): Timeline {
  const barFrames = Math.round((beatsPerBar * 60 * SAMPLE_RATE) / bpm / 4) * 4;
  return { barFrames, tickFrames: barFrames / beatsPerBar / TICKS_PER_BEAT, frames: barFrames * bars };
}

export function mixInto(track: Signal, sound: Signal, start: number, gain: number): void {
  for (let i = 0; i < sound.length; i += 1) track[(start + i) % track.length]! += sound[i]! * gain;
}

function playNote(
  channels: readonly Signal[],
  { attack, release, tail, damping, octaves }: Instrument,
  { midi, gain }: ScoreNote,
  start: number,
  held: number,
  random: Random,
  width: number,
): void {
  const octave = Math.min(Math.max((midi - LOWEST_MIDI) / 12, 0), octaves.length - 1.001);
  const low = octaves[Math.floor(octave)]!;
  const high = octaves[Math.floor(octave) + 1]!;
  const share = octave % 1;
  const blend = (from: number, to: number) => from ** (1 - share) * to ** share;
  const decay = blend(low.decay, high.decay);
  const hz = 440 * 2 ** ((midi - 69) / 12);
  const span = Math.min(held + release * 6, 8);
  const blocks = Math.ceil((span * SAMPLE_RATE) / ENVELOPE_BLOCK);
  const gate = Float32Array.from({ length: blocks + 1 }, (_, block) => {
    const seconds = (block * ENVELOPE_BLOCK) / SAMPLE_RATE;
    return (1 - Math.exp(-seconds / attack)) ** 2 / (1 + Math.exp((seconds - held) / release));
  });
  const [left, right] = channels;
  const total = left!.length;
  low.partials.forEach((_, index) => {
    const partialHz = hz * (index + 1);
    const loudness = gain * blend(low.partials[index]!, high.partials[index]!);
    if (partialHz > SAMPLE_RATE * 0.45 || loudness < SILENT) return;
    const turn = (2 * Math.PI * partialHz) / SAMPLE_RATE;
    const turnSin = Math.sin(turn);
    const turnCos = Math.cos(turn);
    const apart = width * between(random, -1, 1);
    const apartSin = Math.sin(apart);
    const apartCos = Math.cos(apart);
    let sin = 0;
    let cos = 1;
    const rate = ((index + 1) ** damping * ENVELOPE_BLOCK) / decay / SAMPLE_RATE;
    let level = 0;
    for (let block = 0; block < blocks; block += 1) {
      const fading = loudness * ((1 - tail) * Math.exp(-rate * (block + 1)) + tail * Math.exp(-rate * (block + 1) * TAIL_PACE));
      if (fading < SILENT) return;
      const slope = (fading * gate[block + 1]! - level) / ENVELOPE_BLOCK;
      let target = (start + block * ENVELOPE_BLOCK) % total;
      for (let i = 0; i < ENVELOPE_BLOCK; i += 1) {
        left![target]! += level * sin;
        right![target]! += level * (sin * apartCos + cos * apartSin);
        level += slope;
        target = target + 1 === total ? 0 : target + 1;
        const nextSin = sin * turnCos + cos * turnSin;
        cos = cos * turnCos - sin * turnSin;
        sin = nextSin;
      }
    }
  });
}

function renderKnocks({ knock }: Instrument, random: Random): Signal[] {
  return Array.from({ length: KNOCK_TAKES }, () => {
    const out = silence(0.4);
    knock.forEach(([gain, decay], octave) => {
      const centre = LOWEST_KNOCK_HZ * 2 ** octave;
      addNoise(out, random, { low: centre * Math.SQRT1_2, high: centre * Math.SQRT2, gain, decay });
    });
    return out;
  });
}

export function renderRecord(score: Score): Signal[] {
  const { tickFrames, frames } = getTimeline(score);
  const random = createRandom(Math.round(score.bpm * 7919) + score.bars);
  const channels = [new Float32Array(frames), new Float32Array(frames)];
  for (const { instrument, notes } of score.parts) {
    const knocks = [renderKnocks(instrument, random), renderKnocks(instrument, random)];
    for (const note of readNotes(notes)) {
      const start = Math.round(note.tick * tickFrames);
      playNote(channels, instrument, note, start, (note.ticks * tickFrames) / SAMPLE_RATE, random, score.width);
      const take = Math.floor(random() * KNOCK_TAKES);
      channels.forEach((channel, side) => mixInto(channel, knocks[side]![take]!, start, note.gain));
    }
  }
  for (const { strike, hits } of score.drums) {
    const sound = silence(0.8);
    addStrike(sound, random, strike);
    for (const { tick, gain } of readHits(hits)) {
      for (const channel of channels) mixInto(channel, sound, Math.round(tick * tickFrames), gain);
    }
  }
  return channels.map((channel) => channel.map((sample) => sample * score.gain));
}
