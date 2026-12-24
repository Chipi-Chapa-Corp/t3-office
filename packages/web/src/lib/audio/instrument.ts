import { type Random, type Signal, SAMPLE_RATE, closeLoop, createNoiseSource, silence } from "./dsp.ts";
import type { PlayedNote } from "./perform.ts";
import type { Filter, Instrument } from "./score.ts";

const HIGHEST_HZ = SAMPLE_RATE * 0.46;
const PLUCK_RATIOS = [4.6, 8.3, 11.2] as const;
const NOISE_SECONDS = 5.3;
const ENVELOPE_BLOCK = 32;
const SILENT = 0.00004;

function getShade({ from, to, seconds, resonance = 0.5 }: Filter, hz: number, time: number): number {
  const ratio = hz / (to + (from - to) * Math.exp(-time / seconds));
  return 1 / Math.hypot(1 - ratio ** 2, ratio / resonance);
}

function addPartial(
  out: Signal,
  { held, hz, gain, attack, decay, release }: {
    readonly held: number;
    readonly hz: number;
    readonly gain: number;
    readonly attack: number;
    readonly decay: number;
    readonly release: number;
  },
  phase: number,
  bend: ((seconds: number) => number) | null,
  filter?: Filter,
): number {
  const fade = Math.exp(-ENVELOPE_BLOCK / decay / SAMPLE_RATE);
  const letGo = Math.exp(-ENVELOPE_BLOCK / release / SAMPLE_RATE);
  let turn = (2 * Math.PI * hz) / SAMPLE_RATE;
  let angle = phase;
  let swing = 2 * Math.cos(turn);
  let before = Math.sin(phase - turn);
  let now = Math.sin(phase);
  let body = gain;
  let level = 0;
  const end = Math.floor(out.length / ENVELOPE_BLOCK) * ENVELOPE_BLOCK;
  for (let at = 0; at < end; at += ENVELOPE_BLOCK) {
    const seconds = (at + ENVELOPE_BLOCK) / SAMPLE_RATE;
    body *= seconds < held ? fade : fade * letGo;
    if (body < SILENT) return at;
    if (bend) {
      turn = (2 * Math.PI * hz * bend(seconds)) / SAMPLE_RATE;
      swing = 2 * Math.cos(turn);
      before = Math.sin(angle - turn);
      now = Math.sin(angle);
      angle += turn * ENVELOPE_BLOCK;
    }
    const shade = filter ? getShade(filter, hz, seconds) : 1;
    const slope = (body * shade * (1 - Math.exp(-seconds / attack)) - level) / ENVELOPE_BLOCK;
    for (let i = at; i < at + ENVELOPE_BLOCK; i += 1) {
      out[i]! += level * now;
      level += slope;
      const next = swing * now - before;
      before = now;
      now = next;
    }
  }
  return end;
}

function getBend({ vibrato, glide }: Instrument, semitones: number, random: Random): ((seconds: number) => number) | null {
  const swayPhase = random() * 2 * Math.PI;
  const slides = glide !== undefined && semitones !== 0;
  if (!vibrato && !slides) return null;
  return (seconds) => {
    const sway = vibrato ? vibrato.cents * Math.min(1, seconds * 3) * Math.sin(2 * Math.PI * vibrato.hz * seconds + swayPhase) : 0;
    const slide = slides ? semitones * 100 * Math.exp(-seconds / glide) : 0;
    return 2 ** ((sway + slide) / 1200);
  };
}

export function renderNote(
  out: Signal,
  instrument: Instrument,
  note: PlayedNote,
  { seconds, slideFrom, breath }: { readonly seconds: number; readonly slideFrom: number; readonly breath: Signal },
  random: Random,
): number {
  const { low, high, attack, release, damp, ring, pluck, detune, isSynced = false, phase = 0, cents = 0, stretch = 0, air, filter } = instrument;
  const share = Math.min(1, Math.max(0, (note.midi - low.midi) / (high.midi - low.midi)));
  const decay = low.decay ** (1 - share) * high.decay ** share;
  const hz = 440 * 2 ** ((note.midi - 69 + cents / 100) / 12);
  const bend = getBend(instrument, slideFrom - note.midi, random);
  const shape = { held: seconds, attack, release };
  const voices = detune ? [2 ** (-detune / 1200), 2 ** (detune / 1200)] : [1];
  let end = 0;
  low.partials.forEach((lowGain, index) => {
    const partialHz = hz * (index + 1) * Math.sqrt(1 + stretch * (index + 1) ** 2);
    if (partialHz > HIGHEST_HZ) return;
    const gain = (note.gain * 10 ** ((lowGain * (1 - share) + high.partials[index]! * share) / 20)) / Math.sqrt(voices.length);
    const fall = decay / (1 + damp * index);
    for (const voice of voices) {
      const turn = isSynced || (index === 0 && voices.length === 1) ? phase : random();
      end = Math.max(end, addPartial(out, { ...shape, hz: partialHz * voice, gain, decay: fall }, turn * 2 * Math.PI, bend, filter));
    }
  });
  if (ring && hz * ring.ratio < HIGHEST_HZ) {
    end = Math.max(end, addPartial(out, { ...shape, hz: hz * ring.ratio, gain: note.gain * ring.gain, decay: ring.decay }, 0, null));
  }
  if (air) {
    const hold = air.decay ? 0 : Math.max(0, seconds - attack);
    end = Math.max(end, addBreath(out, breath, { attack, hold, decay: air.decay ?? release, gain: air.gain * note.gain }, random));
  }
  if (pluck) {
    for (const ratio of PLUCK_RATIOS) {
      if (hz * ratio > HIGHEST_HZ) continue;
      end = Math.max(end, addPartial(out, { ...shape, attack: 0.0006, hz: hz * ratio, gain: note.gain * pluck, decay: 0.012 }, 0, null));
    }
  }
  return end;
}

function addBreath(
  out: Signal,
  breath: Signal,
  { attack, hold, decay, gain }: { readonly attack: number; readonly hold: number; readonly decay: number; readonly gain: number },
  random: Random,
): number {
  const rise = attack * SAMPLE_RATE;
  const sustain = (attack + hold) * SAMPLE_RATE;
  const fade = Math.exp(-1 / (decay * SAMPLE_RATE));
  const end = Math.min(out.length, Math.round((attack + hold + decay * 6) * SAMPLE_RATE));
  let from = Math.floor(random() * breath.length);
  let level = gain;
  for (let i = 0; i < end; i += 1) {
    if (i > sustain) level *= fade;
    out[i]! += (i < rise ? i / rise : 1) * level * breath[from]!;
    from = from + 1 === breath.length ? 0 : from + 1;
  }
  return end;
}

export function renderNoise(random: Random, low: number, high: number): Signal {
  const next = createNoiseSource(random, low, high);
  return closeLoop(silence(NOISE_SECONDS).map(next), 0.05);
}
