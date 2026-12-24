import { type Signal, SAMPLE_RATE, between, createRandom } from "./dsp.ts";
import { playNote } from "./instrument.ts";
import { type Stereo, type Tape, Orchestra } from "./orchestra.ts";
import { perform } from "./perform.ts";
import { type Score, getPasses, getTimeline } from "./score.ts";

const DRUM_TAKES = 5;
const LEGATO_GAP = 0.1;
const PLAYER_SEED = 1000003;
const TAPE_DRIVE = 1.35;
const NOISE_SECONDS = 5.3;
const NOISE_FADE_SECONDS = 0.05;
const HISS_BANDS = [[1200, 2700, 1], [2500, 5600, 0.55]] as const;

interface Desk {
  readonly orchestra: Orchestra;
  readonly score: Score;
  readonly channels: Stereo;
  readonly sends: Stereo;
}

function place(
  { orchestra, channels, sends }: Desk,
  sounds: Stereo,
  { start, length, gain, pan, send }: { readonly start: number; readonly length: number; readonly gain: number; readonly pan: number; readonly send: number },
): void {
  const angle = ((pan + 1) * Math.PI) / 4;
  for (const side of [0, 1] as const) {
    const total = channels[side].frames;
    const from = ((Math.round(start) % total) + total) % total;
    const dry = gain * Math.SQRT2 * (side === 0 ? Math.cos(angle) : Math.sin(angle));
    orchestra.place(channels[side], sends[side], from, sounds[side], { length, gain: dry, send: dry * send });
  }
}

function addPart(desk: Desk, scratch: Tape, name: string, seed: number): void {
  const { orchestra, score } = desk;
  const { instrument, touch, pan, wide, send, gain } = score.parts[name]!;
  const { beatFrames } = getTimeline(score);
  const breath = instrument.air ? orchestra.makeNoise(NOISE_SECONDS, NOISE_FADE_SECONDS, instrument.air.low, instrument.air.high, seed).noise : scratch;
  for (const { section, beat, pass } of getPasses(score)) {
    const played = perform(section.notes[name] ?? [], touch, seed + pass);
    let last = played[0];
    for (const [order, note] of played.entries()) {
      const isLegato = last!.beat + last!.beats > note.beat - LEGATO_GAP;
      const timing = { seconds: (note.beats * beatFrames) / SAMPLE_RATE, slideFrom: isLegato ? last!.midi : note.midi, breath };
      const length = playNote(orchestra, scratch, instrument, { ...note, gain: note.gain * gain }, timing, createRandom(seed + pass * 8191 + order));
      const start = (beat + note.beat) * beatFrames + note.late * SAMPLE_RATE;
      place(desk, [scratch, scratch], { start, length, gain: 1, pan: order % 2 ? pan + wide : pan - wide, send });
      orchestra.read(scratch).fill(0, 0, length);
      last = note;
    }
  }
}

function addDrum(desk: Desk, name: string, seed: number): void {
  const { orchestra, score } = desk;
  const { strike, seconds, pan, wide = 0, send, gain } = score.drums[name]!;
  const { beatFrames } = getTimeline(score);
  const frames = Math.round(seconds * SAMPLE_RATE);
  let state = seed;
  const hit = (): Tape => {
    const tape = orchestra.tape(frames);
    state = orchestra.addStrike(tape, strike, state);
    return tape;
  };
  const angle = (wide * Math.PI) / 2;
  const takes = Array.from({ length: DRUM_TAKES }, (): Stereo => {
    const left = hit();
    if (wide === 0) return [left, left];
    const other = hit();
    const right = orchestra.tape(frames);
    orchestra.addLooped(right, 0, left, { gain: Math.cos(angle) });
    orchestra.addLooped(right, 0, other, { gain: Math.sin(angle) });
    return [left, right];
  });
  const random = createRandom(state);
  let last = 0;
  for (const { section, beat } of getPasses(score)) {
    for (const { beat: at, gain: loudness } of section.hits[name] ?? []) {
      last = (last + 1 + Math.floor(random() * (DRUM_TAKES - 1))) % DRUM_TAKES;
      const start = (beat + at) * beatFrames + between(random, 0, 0.004) * SAMPLE_RATE;
      const force = loudness * gain * between(random, 0.92, 1.08);
      place(desk, takes[last]!, { start, length: frames, gain: force, pan, send });
    }
  }
}

function addHiss({ orchestra, score, channels }: Desk): void {
  const { beatFrames } = getTimeline(score);
  let seed = 0;
  for (const channel of channels) {
    for (const [low, high, gain] of HISS_BANDS) {
      const hiss = orchestra.makeNoise(NOISE_SECONDS, NOISE_FADE_SECONDS, low, high, seed);
      seed = hiss.seed;
      for (const { section, beat } of getPasses(score)) {
        const from = Math.round(beat * beatFrames);
        const until = Math.round((beat + section.bars * score.beatsPerBar) * beatFrames);
        orchestra.addLooped(channel, from, hiss.noise, { length: until - from, offset: from, gain: section.hiss * gain });
      }
    }
  }
}

export function renderRecord(score: Score): Signal[] {
  const { frames } = getTimeline(score);
  const orchestra = new Orchestra();
  const [left, right, sendLeft, sendRight, scratch] = Array.from({ length: 5 }, () => orchestra.tape(frames)) as [Tape, Tape, Tape, Tape, Tape];
  const desk: Desk = { orchestra, score, channels: [left, right], sends: [sendLeft, sendRight] };
  Object.keys(score.parts).forEach((name, index) => addPart(desk, scratch, name, (index + 1) * PLAYER_SEED));
  Object.keys(score.drums).forEach((name, index) => addDrum(desk, name, -(index + 1) * PLAYER_SEED));
  orchestra.addRoom(desk.channels, desk.sends, { low: 240, blend: 0.25, ...score.room });
  for (const channel of desk.channels) orchestra.saturate(channel, TAPE_DRIVE, score.gain / TAPE_DRIVE);
  addHiss(desk);
  return desk.channels.map((channel) => orchestra.read(channel).slice());
}
