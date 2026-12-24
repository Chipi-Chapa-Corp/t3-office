import { describe, expect, it } from "vitest";
import { seeded } from "../world/random.ts";
import { hzOf, renderPhrase, ringString, SAMPLE_RATE, type Signal } from "./phrase.ts";
import { BAR, CHORD_NAMES, notesOf, stringsOf, strumHand } from "./tunes.ts";
import { VOICES } from "./voices.ts";

const G_MAJOR = new Set([7, 9, 11, 0, 2, 4, 6]);
const TONES: Readonly<Record<(typeof CHORD_NAMES)[number], readonly number[]>> = {
  G: [7, 11, 2], Em: [4, 7, 11], C: [0, 4, 7], D: [2, 6, 9], Am: [9, 0, 4], Bm: [11, 2, 6], Cadd9: [0, 4, 7, 2], Dsus4: [2, 7, 9],
};
const voices = Object.entries(VOICES);

function power(signal: Signal, from: number, to: number): number {
  const part = signal.subarray(from * SAMPLE_RATE, to * SAMPLE_RATE);
  return Math.sqrt(part.reduce((sum, value) => sum + value * value, 0) / part.length);
}

function strengthAt(signal: Signal, hz: number): number {
  const [stepCos, stepSin] = [Math.cos((2 * Math.PI * hz) / SAMPLE_RATE), Math.sin((2 * Math.PI * hz) / SAMPLE_RATE)];
  let [cos, sin, re, im] = [1, 0, 0, 0];
  for (let i = 0; i < signal.length; i += 1) {
    const share = i / signal.length;
    const value = signal[i]! * share * (1 - share);
    re += value * cos;
    im += value * sin;
    [cos, sin] = [cos * stepCos - sin * stepSin, sin * stepCos + cos * stepSin];
  }
  return Math.hypot(re, im);
}

describe.each(voices)("the %s", (_name, voice) => {
  it("plays every chord it is named after, all from one key, so any order sounds right", () => {
    CHORD_NAMES.forEach((name, chord) => {
      const classes = notesOf(voice.tuning, chord).flatMap((note) => (note === null ? [] : [note % 12]));
      for (const tone of classes) expect(G_MAJOR.has(tone) && TONES[name].includes(tone), `${name}: ${tone}`).toBe(true);
      expect(classes).toContain(TONES[name][0]);
    });
  });

  it("is in tune within three cents on its lowest and highest note", () => {
    const notes = voice.tuning.chords.flatMap((_, chord) => notesOf(voice.tuning, chord)).filter((note) => note !== null);
    for (const note of [Math.min(...notes), Math.max(...notes)]) {
      const out = new Float32Array(SAMPLE_RATE);
      ringString(out, hzOf(note), [{ at: 0, strength: 1 }], voice, seeded(note));
      const strengths = Array.from({ length: 41 }, (_, i) => strengthAt(out, hzOf(note + (i - 20) / 100)));
      const best = strengths.indexOf(Math.max(...strengths)) - 20;
      expect(Math.abs(best)).toBeLessThanOrEqual(3);
    }
  });

  it("starts at once, never clips and has died away at the end", () => {
    const phrase = renderPhrase(voice, 0);
    expect(power(phrase, 0, 0.08)).toBeGreaterThan(0.03);
    expect(phrase.every((value) => Math.abs(value) < 1)).toBe(true);
    expect(Math.abs(phrase.at(-1)!)).toBeLessThan(0.001);
    expect(power(phrase, BAR + 1.4, BAR + 1.6)).toBeLessThan(power(phrase, 0, 0.3) * 0.2);
  });

  it("moves the hand through the strings exactly when they are heard", () => {
    for (const stroke of voice.tuning.strokes) {
      const [before, after] = [strumHand(voice.tuning, stroke.at + 0.01), strumHand(voice.tuning, stroke.at + 0.11)];
      expect(Math.sign(after - before)).toBe(stroke.isUp ? 1 : -1);
      expect(stringsOf(notesOf(voice.tuning, 0), stroke).length).toBeGreaterThan(0);
    }
    for (let time = 0; time < BAR + 0.5; time += 1 / 120) expect(Math.abs(strumHand(voice.tuning, time + 1 / 120) - strumHand(voice.tuning, time))).toBeLessThan(0.25);
  });
});

describe("a band", () => {
  it("has no instrument that drowns the others", () => {
    const loudness = voices.map(([, voice]) => power(renderPhrase(voice, 0), 0, BAR));
    expect(Math.max(...loudness) / Math.min(...loudness)).toBeLessThan(1.6);
  });
});
