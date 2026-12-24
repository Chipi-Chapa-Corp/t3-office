import { describe, expect, it, vi } from "vitest";
import { BAR } from "../guitar/tunes.ts";
import type { OfficeSoundEngine } from "../soundEngine.ts";
import { FILM_SECONDS } from "./cinemaFilm.ts";
import { CinemaScore } from "./cinemaScore.ts";

vi.mock("../guitar/phrasebook.ts", () => ({ phraseOf: () => Promise.resolve(new Float32Array(1)) }));

const FRAME = 1 / 30;

function listen(from: number, to: number, loudnessAt: (time: number) => number) {
  const started: { readonly id: string; readonly at: number }[] = [];
  const levels: number[] = [];
  const hushed: string[] = [];
  const score = new CinemaScore();
  let time = from;
  const sounds = {
    playInstrument: (id: string) => started.push({ id, at: time }),
    levelInstrument: (_id: string, loudness: number) => levels.push(loudness),
    hushInstrument: (id: string) => hushed.push(id),
  } as unknown as OfficeSoundEngine;
  for (; time < to; time += FRAME) score.play(sounds, time, loudnessAt(time));
  return { started, levels, hushed };
}

describe("the music of the film", () => {
  it("plays through the picture without a silent bar and stops for the interval", () => {
    const { started } = listen(0, FILM_SECONDS + 15, () => 1);
    const bars = new Set(started.map(({ at }) => Math.floor(at / BAR)));
    expect([...bars]).toEqual(Array.from({ length: bars.size }, (_, i) => i + 1));
    expect(bars.size * BAR).toBeGreaterThan(FILM_SECONDS * 0.8);
    expect(Math.max(...started.map(({ at }) => at))).toBeLessThan(FILM_SECONDS);
  });

  it("comes in on the beat for somebody who arrives in the middle of a bar", () => {
    const { started } = listen(BAR * 5.5, BAR * 7, () => 1);
    expect(started.length).toBeGreaterThan(0);
    for (const { at } of started) expect(at % BAR).toBeLessThan(0.25);
  });

  it("follows the distance while a bar is still ringing and falls silent out of earshot", () => {
    const { levels, hushed } = listen(BAR * 5, BAR * 5.9, (time) => Math.max(0, 1 - (time - BAR * 5)));
    expect(levels.toSorted((a, b) => b - a)).toEqual(levels);
    expect(Math.min(...levels)).toBeLessThan(0.1);
    expect(hushed.length).toBeGreaterThan(0);
  });
});
