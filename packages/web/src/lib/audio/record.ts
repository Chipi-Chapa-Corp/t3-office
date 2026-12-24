import { type Random, type Signal, type Strike, SAMPLE_RATE, addStrike, between, createBiquad, createRandom, silence } from "./dsp.ts";
import { renderNoise, renderNote } from "./instrument.ts";
import { perform } from "./perform.ts";
import { type Room, type Score, type Timeline, getPasses, getTimeline } from "./score.ts";

const DRUM_TAKES = 5;
const LEGATO_GAP = 0.1;
const PLAYER_SEED = 1000003;
const TAPE_DRIVE = 1.35;
const HISS_BANDS = [[1200, 2700, 1], [2500, 5600, 0.55]] as const;

function addRoom(channels: readonly Signal[], sends: readonly Signal[], { seconds, bright, gain, low = 240, blend = 0.25 }: Room): void {
  const lengths = [1031, 1327, 1523, 1871, 2053, 2311, 2539, 2801];
  const lines = lengths.map((length) => ({
    memory: new Float32Array(length),
    at: 0,
    low: 0,
    keep: 10 ** ((-3 * length) / SAMPLE_RATE / seconds),
  }));
  const damp = 1 - Math.exp((-2 * Math.PI * bright) / SAMPLE_RATE);
  const thin = channels.map(() => createBiquad("highpass", low));
  const total = channels[0]!.length;
  const warmUp = Math.min(total, Math.round(seconds * SAMPLE_RATE));
  for (let i = -warmUp; i < total; i += 1) {
    const from = (i + total) % total;
    let sum = 0;
    for (const line of lines) {
      line.low += damp * (line.memory[line.at]! - line.low);
      sum += line.low;
    }
    sum *= 2 / lines.length;
    let left = 0;
    let right = 0;
    for (let index = 0; index < lines.length; index += 1) {
      const line = lines[index]!;
      const heard = line.low;
      if (index % 2) right += index % 4 === 1 ? heard : -heard;
      else left += index % 4 === 0 ? heard : -heard;
      line.memory[line.at] = sends[index % 2]![from]! + (heard - sum) * line.keep;
      line.at = line.at + 1 === line.memory.length ? 0 : line.at + 1;
    }
    const near = gain * thin[0]!.process(left + (right - left) * blend);
    const far = gain * thin[1]!.process(right + (left - right) * blend);
    if (i < 0) continue;
    channels[0]![i]! += near;
    channels[1]![i]! += far;
  }
}

function addHiss(channels: readonly Signal[], score: Score, { beatFrames }: Timeline, random: Random): void {
  for (const channel of channels) {
    for (const [low, high, gain] of HISS_BANDS) {
      const noise = renderNoise(random, low, high);
      for (const { section, beat } of getPasses(score)) {
        const from = Math.round(beat * beatFrames);
        const until = Math.round((beat + section.bars * score.beatsPerBar) * beatFrames);
        for (let i = from; i < until && section.hiss > 0; i += 1) channel[i]! += section.hiss * gain * noise[i % noise.length]!;
      }
    }
  }
}

function renderDrum(strike: Strike, seconds: number, wide: number, random: Random): readonly [Signal, Signal] {
  const left = silence(seconds);
  addStrike(left, random, strike);
  if (wide === 0) return [left, left];
  const other = silence(seconds);
  addStrike(other, random, strike);
  const angle = (wide * Math.PI) / 2;
  return [left, left.map((sample, i) => sample * Math.cos(angle) + other[i]! * Math.sin(angle))];
}

interface Desk {
  readonly channels: readonly [Signal, Signal];
  readonly sends: readonly [Signal, Signal];
}

function place(
  { channels, sends }: Desk,
  sounds: readonly [Signal, Signal],
  { start, length, gain, pan, send }: { readonly start: number; readonly length: number; readonly gain: number; readonly pan: number; readonly send: number },
): void {
  const angle = ((pan + 1) * Math.PI) / 4;
  const total = channels[0].length;
  for (const side of [0, 1] as const) {
    const sound = sounds[side];
    const channel = channels[side];
    const room = sends[side];
    const dry = gain * Math.SQRT2 * (side === 0 ? Math.cos(angle) : Math.sin(angle));
    const wet = dry * send;
    let target = ((Math.round(start) % total) + total) % total;
    for (let i = 0; i < length; i += 1) {
      channel[target]! += sound[i]! * dry;
      room[target]! += sound[i]! * wet;
      target = target + 1 === total ? 0 : target + 1;
    }
  }
}

function addPart(desk: Desk, score: Score, name: string, seed: number): void {
  const { instrument, touch, pan, wide, send, gain } = score.parts[name]!;
  const { frames, beatFrames } = getTimeline(score);
  const scratch = new Float32Array(frames);
  const breath = instrument.air ? renderNoise(createRandom(seed), instrument.air.low, instrument.air.high) : scratch;
  for (const { section, beat, pass } of getPasses(score)) {
    const played = perform(section.notes[name] ?? [], touch, seed + pass);
    let last = played[0];
    for (const [order, note] of played.entries()) {
      const isLegato = last!.beat + last!.beats > note.beat - LEGATO_GAP;
      const timing = { seconds: (note.beats * beatFrames) / SAMPLE_RATE, slideFrom: isLegato ? last!.midi : note.midi, breath };
      const length = renderNote(scratch, instrument, { ...note, gain: note.gain * gain }, timing, createRandom(seed + pass * 8191 + order));
      const start = (beat + note.beat) * beatFrames + note.late * SAMPLE_RATE;
      place(desk, [scratch, scratch], { start, length, gain: 1, pan: order % 2 ? pan + wide : pan - wide, send });
      scratch.fill(0, 0, length);
      last = note;
    }
  }
}

function addDrum(desk: Desk, score: Score, name: string, seed: number): void {
  const { strike, seconds, pan, wide = 0, send, gain } = score.drums[name]!;
  const { beatFrames } = getTimeline(score);
  const random = createRandom(seed);
  const takes = Array.from({ length: DRUM_TAKES }, () => renderDrum(strike, seconds, wide, random));
  let last = 0;
  for (const { section, beat } of getPasses(score)) {
    for (const hit of section.hits[name] ?? []) {
      last = (last + 1 + Math.floor(random() * (DRUM_TAKES - 1))) % DRUM_TAKES;
      const start = (beat + hit.beat) * beatFrames + between(random, 0, 0.004) * SAMPLE_RATE;
      const force = hit.gain * gain * between(random, 0.92, 1.08);
      place(desk, takes[last]!, { start, length: takes[last]![0].length, gain: force, pan, send });
    }
  }
}

export function renderRecord(score: Score): Signal[] {
  const { frames } = getTimeline(score);
  const channels = [new Float32Array(frames), new Float32Array(frames)] as const;
  const sends = [new Float32Array(frames), new Float32Array(frames)] as const;
  Object.keys(score.parts).forEach((name, index) => addPart({ channels, sends }, score, name, (index + 1) * PLAYER_SEED));
  Object.keys(score.drums).forEach((name, index) => addDrum({ channels, sends }, score, name, -(index + 1) * PLAYER_SEED));
  addRoom(channels, sends, score.room);
  for (const channel of channels) {
    for (let i = 0; i < frames; i += 1) channel[i] = (Math.tanh(channel[i]! * TAPE_DRIVE) / TAPE_DRIVE) * score.gain;
  }
  addHiss(channels, score, getTimeline(score), createRandom(0));
  return [...channels];
}
