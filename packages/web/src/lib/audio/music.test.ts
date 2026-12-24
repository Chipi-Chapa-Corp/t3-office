import { VINYL_TRACKS } from "@t3-office/protocol";
import { describe, expect, it } from "vitest";
import { type Signal, createRandom, measureLoudness } from "./dsp.ts";
import { SCORES } from "./music.ts";
import { type Touch, createDrift, perform } from "./perform.ts";
import { renderRecord } from "./record.ts";
import { type Score, getPasses, getTimeline, readScore } from "./score.ts";
import { TENSION_LAYERS, TENSION_LAYER_NAMES, composeTension, getLayerGain, getTension, readHarmony, renderTension } from "./tension.ts";

const TRACK_IDS = VINYL_TRACKS.map(({ id }) => id);
const readTrack = (id: keyof typeof SCORES): Score => readScore(SCORES[id]);

function getPeak(signal: Signal): number {
  return signal.reduce((peak, sample) => Math.max(peak, Math.abs(sample)), 0);
}

function getPower(signal: Signal): number {
  return 10 * Math.log10(signal.reduce((sum, sample) => sum + sample ** 2, 0) / signal.length);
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
  it.each(TRACK_IDS)("%s is a score a band could play", (id) => {
    const score = readTrack(id);
    for (const { instrument } of Object.values(score.parts)) expect(instrument.high.midi).toBeGreaterThan(instrument.low.midi);
    for (const { section } of getPasses(score)) {
      const beats = section.bars * score.beatsPerBar;
      const events = [...Object.values(section.notes).flat(), ...Object.values(section.hits).flat()];
      for (const { beat, gain } of events) {
        expect(beat).toBeLessThan(beats);
        expect(gain).toBeGreaterThan(0);
        expect(gain).toBeLessThanOrEqual(1);
      }
      expect(Object.keys(section.notes).filter((part) => !(part in score.parts))).toEqual([]);
      expect(Object.keys(section.hits).filter((drum) => !(drum in score.drums))).toEqual([]);
      for (const notes of Object.values(section.notes)) {
        expect(notes.length / beats).toBeLessThan(12);
        for (const { midi } of notes) {
          expect(midi).toBeGreaterThanOrEqual(24);
          expect(midi).toBeLessThanOrEqual(108);
        }
      }
    }
    const seconds = getTimeline(score).frames / 32000;
    expect(seconds).toBeGreaterThan(40);
    expect(seconds).toBeLessThan(90);
  });

  it.each(["new_year", "retro_arcade"] as const)("%s sounds the notes of its score in a seamless stereo loop", (id) => {
    const score = readTrack(id);
    const channels = renderRecord(score);
    for (const channel of channels) {
      expectSeamless(channel);
      expect(getPeak(channel)).toBeLessThan(1.1);
    }
    expect(getPower(channels[0]!)).toBeGreaterThan(-20);
    expect(getPower(channels[0]!)).toBeLessThan(-12);
    const { beatFrames } = getTimeline(score);
    const loudest = Array.from(getPasses(score), ({ section, beat }) =>
      Object.entries(section.notes).flatMap(([part, notes]) =>
        notes.map((note) => ({ ...note, beat: beat + note.beat, midi: note.midi + (score.parts[part]!.instrument.cents ?? 0) / 100 })),
      ),
    )
      .flat()
      .filter(({ midi, beats }) => midi > 60 && beats > 0.45)
      .sort((a, b) => b.gain - a.gain)
      .slice(0, 20);
    const heard = loudest.filter(({ beat, midi }) => {
      const from = Math.round((beat + 0.04) * beatFrames);
      return getPitchShare(channels[0]!, midi, from, 6400) > 3 * getPitchShare(channels[0]!, midi + 1, from, 6400);
    });
    expect(heard.length).toBeGreaterThan(15);
  });
});

describe("live playing", () => {
  const notes = Array.from({ length: 400 }, (_, index) => ({ beat: index / 4, midi: 60 + (index % 12), beats: 0.25, gain: index % 4 === 3 ? 0.1 : 0.8 }));
  const touch: Touch = { timing: 0.004, dynamics: 1, strum: 0, lazy: 0, skip: 0.5 };

  it("repeats itself for one seed, differs between passes and drops only quiet notes", () => {
    const first = perform(notes, touch, 1);
    expect(perform(notes, touch, 1)).toEqual(first);
    expect(perform(notes, touch, 2)).not.toEqual(first);
    expect(first.length).toBeLessThan(400);
    expect(first.filter(({ beat }) => (beat * 4) % 4 !== 3)).toHaveLength(300);
    for (const { late } of first) expect(Math.abs(late)).toBeLessThan(0.03);
  });

  it("wanders like a human hand: the neighbours lean the same way, distant notes do not", () => {
    const drift = createDrift(createRandom(5));
    const values = Array.from({ length: 20000 }, drift);
    const correlate = (lag: number) => values.slice(lag).reduce((sum, value, index) => sum + value * values[index]!, 0) / values.reduce((sum, value) => sum + value ** 2, 0);
    expect(correlate(1)).toBeGreaterThan(0.45);
    expect(correlate(10)).toBeGreaterThan(0.15);
    expect(Math.abs(correlate(400))).toBeLessThan(0.1);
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
    const { frames } = getTimeline(readTrack(id));
    for (const layer of TENSION_LAYER_NAMES) {
      expect(frames % getTimeline(composeTension(layer, readTrack(id))).frames).toBe(0);
    }
  });

  it.each(TENSION_LAYER_NAMES)("%s loops without a click", (layer) => {
    const channels = renderTension(layer, readTrack("retro_arcade"));
    for (const channel of channels) {
      expectSeamless(channel);
      expect(getPeak(channel)).toBeLessThan(1);
    }
    expect(measureLoudness(channels, 0.4)).toBeCloseTo(TENSION_LAYERS[layer].level, 1);
  });

  it.each(TRACK_IDS)("follows the bass line of %s", (id) => {
    const score = readTrack(id);
    const harmony = readHarmony(score);
    const { frames, beatFrames } = getTimeline(score);
    const span = frames / beatFrames / harmony.length;
    const [{ notes }] = composeTension("drive", score).sections as [Score["sections"][number]];
    const downbeats = notes.engine!.filter(({ beat }) => beat % span === 0);
    expect(downbeats.map(({ midi }) => midi % 12)).toEqual(harmony.map(({ bass }) => bass));
  });

  it("swings with a record that swings and stays off its cymbals when it has none", () => {
    const getTicks = (id: keyof typeof SCORES) => {
      const { sections, drums } = composeTension("pulse", readTrack(id));
      return { places: new Set(sections[0]!.hits.tick!.map(({ beat }) => beat % 1)), top: Math.max(...drums.tick!.strike.noise.map(({ high }) => high)) };
    };
    expect(getTicks("new_year").places).not.toContain(0.5);
    expect(getTicks("retro_arcade").places).toContain(0.5);
    expect(getTicks("snowfall_piano").top).toBeLessThan(getTicks("retro_arcade").top / 3);
  });

  it("does not make up a third the record never plays", () => {
    const score = readTrack("retro_arcade");
    const silentThirds = readHarmony(score).filter(({ third }) => third === 0);
    expect(silentThirds.length).toBeGreaterThan(0);
    const played = new Set(score.sections.flatMap(({ notes }) => Object.values(notes).flat()).map(({ midi }) => midi % 12));
    for (const { bass, third } of readHarmony(score)) expect(played).toContain((bass + third) % 12);
  });
});
