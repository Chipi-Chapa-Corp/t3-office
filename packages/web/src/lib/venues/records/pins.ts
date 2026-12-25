import { SAMPLE_RATE, type Signal } from "../../audio/dsp.ts";

export const TEETH = [392, 440, 523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66] as const;
export const STEPS = 16;
export const STEP_SECONDS = 0.21;
const DIGIT = 32;
const RINGS = 1.1;
const SETTLES = 0.004;
const LOUDEST = 0.7;
const OVERTONES = [{ times: 1, share: 1, fade: 1 }, { times: 2.76, share: 0.34, fade: 0.42 }, { times: 5.4, share: 0.12, fade: 0.18 }] as const;

export type Pins = readonly number[];

export const NO_PINS: Pins = Array.from({ length: STEPS }, () => 0);

export const hasPin = (pins: Pins, step: number, tooth: number): boolean => ((pins[step]! >> tooth) & 1) === 1;

export const togglePin = (pins: Pins, step: number, tooth: number): Pins => pins.map((row, i) => (i === step ? row ^ (1 << tooth) : row));

export function writePins(pins: Pins): string {
  return pins.map((row) => Math.floor(row / DIGIT).toString(DIGIT) + (row % DIGIT).toString(DIGIT)).join("");
}

export function readPins(note: string): Pins | null {
  if (!/^(?:[0-9a-f][0-9a-v]){16}$/.test(note)) return null;
  return Array.from({ length: STEPS }, (_, i) => parseInt(note.slice(i * 2, i * 2 + 2), DIGIT));
}

function pluck(hz: number): Signal {
  const length = Math.floor(RINGS * SAMPLE_RATE);
  return Float32Array.from({ length }, (_, i) => {
    const age = i / SAMPLE_RATE;
    const ending = Math.min(1, age / SETTLES, (length - i) / (0.1 * SAMPLE_RATE));
    return ending * OVERTONES.reduce((sum, { times, share, fade }) => sum + share * Math.sin(Math.PI * 2 * hz * times * age) * Math.exp((-age * 4) / fade), 0);
  });
}

export function playPins(pins: Pins): Signal {
  const stepLength = Math.round(STEP_SECONDS * SAMPLE_RATE);
  const loop = new Float32Array(stepLength * STEPS);
  for (const [tooth, hz] of TEETH.entries()) {
    const note = pluck(hz);
    for (let step = 0; step < STEPS; step += 1) {
      if (hasPin(pins, step, tooth)) note.forEach((value, i) => (loop[(step * stepLength + i) % loop.length]! += value));
    }
  }
  const peak = loop.reduce((most, value) => Math.max(most, Math.abs(value)), 0);
  return peak > LOUDEST ? loop.map((value) => (value * LOUDEST) / peak) : loop;
}
