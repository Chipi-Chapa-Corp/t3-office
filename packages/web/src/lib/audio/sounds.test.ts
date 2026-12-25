import { describe, expect, it } from "vitest";
import { AMBIENCES, AMBIENCE_NAMES, renderAmbience, renderRoomEcho } from "./ambience.ts";
import { type Signal, SAMPLE_RATE, addImpact, closeLoop, createBiquad, createRandom, measureLoudness, resampleImpulse, silence } from "./dsp.ts";
import { type SoundName, SOUNDS, SOUND_NAMES, renderSound } from "./sounds.ts";

const OCTAVES = [60, 125, 250, 500, 1000, 2000, 4000, 8000, 14000];

const RECORDED_SPECTRA = {
  key: [-9.9, -9.1, -8.7, -8.3, -9.7, -10.7, -9.3, -12],
  stepWood: [-3.2, -3.9, -10.4, -18.9, -27.3, -36.8, -47.3, -59],
  stepStone: [-12, -5.6, -4.1, -7.4, -13.9, -18.1, -22.5, -31.7],
} as const satisfies Partial<Record<SoundName, readonly number[]>>;

function getPeak(signal: Signal): number {
  return signal.reduce((peak, sample) => Math.max(peak, Math.abs(sample)), 0);
}

function getOctaveShares(signal: Signal): number[] {
  const energies = OCTAVES.slice(1).map((high, index) => {
    const highpass = createBiquad("highpass", OCTAVES[index]!);
    const lowpass = createBiquad("lowpass", high);
    return signal.reduce((sum, sample) => sum + lowpass.process(highpass.process(sample)) ** 2, 0);
  });
  const total = energies.reduce((sum, energy) => sum + energy, 0);
  return energies.map((energy) => 10 * Math.log10(energy / total));
}

function getLargestStep(signal: Signal): number {
  let largest = 0;
  for (let i = 1; i < signal.length; i += 1) largest = Math.max(largest, Math.abs(signal[i]! - signal[i - 1]!));
  return largest;
}

describe("sound effects", () => {
  it.each(SOUND_NAMES)("%s is clean, starts and ends in silence and sits at its place in the mix", (name) => {
    const takes = renderSound(name);
    expect(takes).toHaveLength(SOUNDS[name].variants);
    for (const take of takes) {
      expect(take.every(Number.isFinite)).toBe(true);
      expect(getPeak(take)).toBeLessThan(0.7);
      expect(Math.abs(take[0]!)).toBeLessThan(0.001);
      expect(Math.abs(take.at(-1)!)).toBeLessThan(0.001);
      expect(measureLoudness([take])).toBeCloseTo(SOUNDS[name].level, 1);
    }
  });

  it.each(["key", "stepWood", "stepStone", "stepGrass", "stepWater", "paddle", "chess"] as const)(
    "%s never repeats itself, so a fast run of it does not turn into a machine gun",
    (name) => {
      const takes = renderSound(name);
      const differences = takes.flatMap((take, index) =>
        takes.slice(0, index).map((other) => {
          const energy = take.reduce((sum, sample) => sum + sample ** 2, 0);
          return take.reduce((sum, sample, i) => sum + (sample - other[i]!) ** 2, 0) / energy;
        }),
      );
      differences.sort((a, b) => a - b);
      expect(differences[Math.floor(differences.length / 2)]).toBeGreaterThan(0.2);
    },
  );

  it.each(Object.entries(RECORDED_SPECTRA))("%s keeps the colour of the recording it was modelled on", (name, recorded) => {
    const shares = renderSound(name as SoundName).map(getOctaveShares);
    recorded.forEach((expected, octave) => {
      const average = shares.reduce((sum, share) => sum + share[octave]!, 0) / shares.length;
      const tolerance = expected > -20 ? 5 : 9;
      expect(Math.abs(average - expected)).toBeLessThan(tolerance);
    });
  });
});

it("sounds duller, not only quieter, when a body is hit softer", () => {
  const body = { low: 100, high: 12000, modes: 40, tilt: 0, ring: 0.01, damping: 0.5 };
  const [hard, soft] = [0.00005, 0.001].map((contact) => {
    const out = silence(0.2);
    addImpact(out, createRandom(1), body, { at: 0, contact });
    const shares = getOctaveShares(out);
    return shares[6]! - shares[1]!;
  });
  expect(hard! - soft!).toBeGreaterThan(20);
});

describe("ambience loops", () => {
  it("closes a steady noise without a dip where its end fades into its start", () => {
    const random = createRandom(5);
    const fadeSeconds = 0.25;
    const loop = closeLoop(silence(8).map(() => random() * 2 - 1), fadeSeconds);
    const getPower = (part: Signal) => part.reduce((sum, sample) => sum + sample ** 2, 0) / part.length;
    const seam = getPower(loop.slice(0, fadeSeconds * SAMPLE_RATE)) / getPower(loop);
    expect(Math.abs(10 * Math.log10(seam))).toBeLessThan(0.3);
  });

  it.each(AMBIENCE_NAMES)("%s loops without a click or a jump in loudness", (name) => {
    for (const channel of renderAmbience(name)) {
      expect(Math.abs(channel[0]! - channel.at(-1)!)).toBeLessThanOrEqual(getLargestStep(channel));
      const edge = 6400;
      const seam = Float32Array.from([...channel.slice(-edge), ...channel.slice(0, edge)]);
      expect(Math.abs(measureLoudness([seam], 0.2) - measureLoudness([channel], 0.2))).toBeLessThan(12);
    }
    expect(AMBIENCES[name].reach).toBeGreaterThan(0);
  });

  it("rings the room echo with the same strength at any device sample rate", () => {
    const [impulse] = renderRoomEcho();
    const getWeight = (signal: Signal, rate: number) => signal.reduce((sum, sample) => sum + sample ** 2, 0) * rate;
    const reference = getWeight(resampleImpulse(impulse!, 32000), 32000);
    for (const rate of [44100, 48000]) {
      expect(getWeight(resampleImpulse(impulse!, rate), rate) / reference).toBeGreaterThan(0.55);
      expect(getWeight(resampleImpulse(impulse!, rate), rate) / reference).toBeLessThan(1.05);
    }
  });
});
