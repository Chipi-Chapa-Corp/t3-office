import { seeded } from "../world/random.ts";
import { BAR, notesOf, stringsOf } from "./tunes.ts";
import type { Resonance, Voice } from "./voices.ts";

export const SAMPLE_RATE = 32000;
const RING_OUT = 1.6;
const FADE = 0.5;
const LOUDEST = 0.86;
const EVEN_POWER = 0.16;
const STILL_MOVING = 0.35;
const LEAST_DELAY = 0.2;

export type Signal = Float32Array<ArrayBuffer>;

interface Pluck {
  readonly at: number;
  readonly strength: number;
}

export function hzOf(note: number): number {
  return 440 * 2 ** ((note - 69) / 12);
}

function burst(length: number, { softness, pickAt }: Voice, strength: number, random: () => number): Float64Array {
  const noise = new Float64Array(length);
  const smooth = Math.min(0.92, softness + (1 - strength) * 0.3);
  let level = 0;
  for (let pass = 0; pass < 2; pass += 1) {
    for (let i = 0; i < length; i += 1) {
      level = level * smooth + (pass === 0 ? random() * 2 - 1 : noise[i]!) * (1 - smooth);
      noise[i] = level;
    }
  }
  const gap = Math.max(1, Math.round(length * pickAt));
  const plucked = noise.map((value, i) => value - noise[(i + length - gap) % length]!);
  const middle = plucked.reduce((sum, value) => sum + value, 0) / length;
  const power = Math.sqrt(plucked.reduce((sum, value) => sum + (value - middle) ** 2, 0) / length);
  return plucked.map((value) => ((value - middle) / power) * strength);
}

export function ringString(out: Signal, hz: number, plucks: readonly Pluck[], voice: Voice, random: () => number): void {
  const period = SAMPLE_RATE / hz;
  const length = Math.floor(period - voice.mellow - LEAST_DELAY);
  const rest = period - voice.mellow - length;
  const tune = (1 - rest) / (1 + rest);
  const keep = 10 ** (-3 / (hz * voice.ring));
  const line = new Float64Array(length);
  let [last, lagIn, lagOut, at, next] = [0, 0, 0, 0, 0];
  for (let i = Math.round(plucks[0]!.at * SAMPLE_RATE); i < out.length; i += 1) {
    if (next < plucks.length && i >= Math.round(plucks[next]!.at * SAMPLE_RATE)) {
      const fresh = burst(length, voice, plucks[next]!.strength, random);
      for (let k = 0; k < length; k += 1) line[(at + k) % length] = line[(at + k) % length]! * STILL_MOVING + fresh[k]!;
      next += 1;
    }
    const sample = line[at]!;
    const damped = keep * ((1 - voice.mellow) * sample + voice.mellow * last);
    last = sample;
    const turned = tune * damped + lagIn - tune * lagOut;
    lagIn = damped;
    lagOut = turned;
    line[at] = turned;
    at = at + 1 === length ? 0 : at + 1;
    out[i]! += sample;
  }
}

function resonate(input: Signal, { hz, q, gain }: Resonance, out: Signal): void {
  const angle = (2 * Math.PI * hz) / SAMPLE_RATE;
  const alpha = Math.sin(angle) / (2 * q);
  const [b, a1, a2] = [(alpha * gain) / (1 + alpha), (-2 * Math.cos(angle)) / (1 + alpha), (1 - alpha) / (1 + alpha)];
  let [x1, x2, y1, y2] = [0, 0, 0, 0];
  for (let i = 0; i < input.length; i += 1) {
    const x = input[i]!;
    const y = b * (x - x2) - a1 * y1 - a2 * y2;
    [x2, x1, y2, y1] = [x1, x, y1, y];
    out[i]! += y;
  }
}

function soften(signal: Signal, hz: number): void {
  const share = 1 - Math.exp((-2 * Math.PI * hz) / SAMPLE_RATE);
  let [first, second] = [0, 0];
  for (let i = 0; i < signal.length; i += 1) {
    first += (signal[i]! - first) * share;
    second += (first - second) * share;
    signal[i] = second;
  }
}

function peakOf(signal: Signal): number {
  return signal.reduce((peak, value) => Math.max(peak, Math.abs(value)), 0);
}

export function renderPhrase(voice: Voice, chord: number): Signal {
  const { tuning, rake, body, direct, drive, top } = voice;
  const random = seeded(chord * 97 + 11);
  const notes = notesOf(tuning, chord);
  const plucks = notes.map((): Pluck[] => []);
  for (const stroke of tuning.strokes) {
    stringsOf(notes, stroke).forEach((string, order) => {
      plucks[string]!.push({ at: stroke.at + order * rake * (1.25 - stroke.strength * 0.4), strength: stroke.strength * (0.9 + random() * 0.2) });
    });
  }
  const strings = new Float32Array(Math.round((BAR + RING_OUT) * SAMPLE_RATE));
  notes.forEach((note, string) => {
    if (note !== null && plucks[string]!.length > 0) ringString(strings, hzOf(note), plucks[string]!, voice, random);
  });
  const out = strings.map((value) => value * direct);
  for (const resonance of body) resonate(strings, resonance, out);
  if (drive > 0) {
    const push = drive / peakOf(out);
    for (let i = 0; i < out.length; i += 1) out[i] = Math.tanh(out[i]! * push);
  }
  soften(out, top);
  const played = out.subarray(0, BAR * SAMPLE_RATE);
  const power = Math.sqrt(played.reduce((sum, value) => sum + value * value, 0) / played.length);
  const level = Math.min(LOUDEST / peakOf(out), EVEN_POWER / power);
  const fade = FADE * SAMPLE_RATE;
  return out.map((value, i) => value * level * Math.min(1, (out.length - i) / fade));
}
