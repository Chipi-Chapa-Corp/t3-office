import { VINYL_TRACKS } from "@t3-office/protocol";
import { describe, expect, it } from "vitest";
import { type Signal, measureLoudness } from "./dsp.ts";
import { SCORES } from "./music.ts";
import { TICKS_PER_BEAT, getTimeline, readHits, readNotes, renderRecord } from "./record.ts";
import { TENSION_LAYERS, TENSION_LAYER_NAMES, getLayerGain, getTension, readHarmony, renderTension } from "./tension.ts";

const TRACK_IDS = VINYL_TRACKS.map(({ id }) => id);

function getPeak(signal: Signal): number {
  return signal.reduce((peak, sample) => Math.max(peak, Math.abs(sample)), 0);
}

function getLargestStep(signal: Signal): number {
  let largest = 0;
  for (let i = 1; i < signal.length; i += 1) largest = Math.max(largest, Math.abs(signal[i]! - signal[i - 1]!));
  return largest;
}

function expectSeamless(channel: Signal): void {
  expect(channel.every(Number.isFinite)).toBe(true);
  expect(Math.abs(channel[0]! - channel.at(-1)!)).toBeLessThanOrEqual(getLargestStep(channel));
}

function getPitchShare(signal: Signal, midi: number, from: number, frames: number): number {
  const turn = (2 * Math.PI * 440 * 2 ** ((midi - 69) / 12)) / 32000;
  let real = 0;
  let imaginary = 0;
  let energy = 0;
  for (let i = 0; i < frames; i += 1) {
    const sample = signal[(from + i) % signal.length]!;
    real += sample * Math.cos(turn * i);
    imaginary += sample * Math.sin(turn * i);
    energy += sample ** 2;
  }
  return (2 * (real ** 2 + imaginary ** 2)) / frames / energy;
}

describe("vinyl records", () => {
  it.each(TRACK_IDS)("%s is written inside its form, in the range of real instruments", (id) => {
    const score = SCORES[id];
    const ticks = score.bars * score.beatsPerBar * TICKS_PER_BEAT;
    const notes = score.parts.flatMap((part) => readNotes(part.notes));
    const hits = score.drums.flatMap((drum) => readHits(drum.hits));
    expect(notes.length).toBeGreaterThan(100);
    for (const { tick, gain } of [...notes, ...hits]) {
      expect(tick).toBeLessThan(ticks);
      expect(gain).toBeGreaterThan(0);
      expect(gain).toBeLessThanOrEqual(1);
    }
    for (const { midi } of notes) {
      expect(midi).toBeGreaterThanOrEqual(24);
      expect(midi).toBeLessThanOrEqual(108);
    }
    const seconds = getTimeline(score).frames / 32000;
    expect(seconds).toBeGreaterThan(40);
    expect(seconds).toBeLessThan(90);
  });

  it.each(["new_year", "retro_arcade"] as const)("%s sounds the notes of its score in a seamless stereo loop", (id) => {
    const channels = renderRecord(SCORES[id]);
    for (const channel of channels) {
      expectSeamless(channel);
      expect(getPeak(channel)).toBeLessThan(1.1);
    }
    expect(measureLoudness(channels, 3)).toBeGreaterThan(-27);
    expect(measureLoudness(channels, 3)).toBeLessThan(-17);
    const { tickFrames } = getTimeline(SCORES[id]);
    const loudest = SCORES[id].parts
      .flatMap((part) => readNotes(part.notes))
      .filter(({ midi, ticks }) => midi > 60 && ticks > 12)
      .sort((a, b) => b.gain - a.gain)
      .slice(0, 20);
    const heard = loudest.filter(({ tick, midi }) => {
      const from = Math.round((tick + 1) * tickFrames);
      return getPitchShare(channels[0]!, midi, from, 6400) > 3 * getPitchShare(channels[0]!, midi + 1, from, 6400);
    });
    expect(heard.length).toBeGreaterThan(15);
  });
});

describe("tension", () => {
  it("leaves a small office alone and hardens the music with every new room", () => {
    for (const rooms of [0, 1, 4]) {
      for (const layer of TENSION_LAYER_NAMES) expect(getLayerGain(layer, getTension(rooms))).toBe(0);
    }
    for (const layer of TENSION_LAYER_NAMES) {
      const gains = Array.from({ length: 40 }, (_, rooms) => getLayerGain(layer, getTension(rooms)));
      expect(gains).toEqual([...gains].sort((a, b) => a - b));
      expect(gains.at(-1)).toBe(1);
      for (let rooms = 1; rooms < gains.length; rooms += 1) expect(gains[rooms]! - gains[rooms - 1]!).toBeLessThan(0.5);
    }
  });

  it.each(TRACK_IDS)("keeps every layer in step with %s", (id) => {
    const { frames, barFrames } = getTimeline(SCORES[id]);
    for (const layer of TENSION_LAYER_NAMES) {
      const recipe = TENSION_LAYERS[layer];
      const length = "bars" in recipe ? recipe.bars * barFrames : frames;
      expect(frames % length).toBe(0);
    }
  });

  it.each(TENSION_LAYER_NAMES)("%s loops without a click", (layer) => {
    const [channel] = renderTension(layer, SCORES.retro_arcade);
    expectSeamless(channel!);
    expect(getPeak(channel!)).toBeLessThan(1);
    expect(measureLoudness([channel!], 0.4)).toBeCloseTo(TENSION_LAYERS[layer].level, 1);
  });

  it("drives the bass under the harmony of the record", () => {
    const score = SCORES.synth_drive;
    const harmony = readHarmony(score);
    const [drive] = renderTension("drive", score);
    const step = (2 * TICKS_PER_BEAT * getTimeline(score).tickFrames);
    const inKey = harmony.filter(({ bass }, index) => {
      const midi = 28 + ((bass - 28 + 120) % 12);
      const at = Math.round(index * step);
      return getPitchShare(drive!, midi, at, 5000) > getPitchShare(drive!, midi + 6, at, 5000);
    });
    expect(inKey.length / harmony.length).toBeGreaterThan(0.95);
  });
});
