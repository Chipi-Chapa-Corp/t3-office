import { ARROWS, CAT_EVENTS, DANCE_BARS, MoonCat, MoonStep, TICKS_PER_SECOND } from "@t3-office/protocol";
import { beforeEach, expect, it, vi } from "vitest";
import { SAMPLE_RATE } from "../guitar/phrase.ts";
import type { OfficeSoundEngine, SoundSpot } from "../soundEngine.ts";
import { BARS, renderBar, TICKS_PER_BAR } from "./chiptune.ts";
import { MachineSounds } from "./machineSounds.ts";

const [played, hushed] = [vi.fn(), vi.fn()];
const sounds = { hush: hushed } as unknown as OfficeSoundEngine;
const [near, outOfEarshot] = [true, false].map((isHeard) => ({ isHeard, sing: played }) as unknown as SoundSpot) as [SoundSpot, SoundSpot];

beforeEach(() => {
  vi.stubGlobal("Worker", class { postMessage() {} });
  played.mockClear();
  hushed.mockClear();
});

it("plays every bar of the song once, on its beat, and stops with it", () => {
  const [dance, speaker] = [new MoonStep(), new MachineSounds("m", "moon_step")];
  const starts: number[] = [];
  while (!dance.isOver) {
    dance.step(0);
    speaker.play(dance, 0, near, sounds);
    if (played.mock.calls.length > starts.length) starts.push(dance.tick % TICKS_PER_BAR);
  }
  expect(starts).toHaveLength(DANCE_BARS);
  expect(Math.max(...starts)).toBeLessThanOrEqual(1);
  expect(hushed).toHaveBeenCalled();
});

it("is silent out of earshot and calls out what happens to the cat", () => {
  const [cat, speaker] = [new MoonCat(5), new MachineSounds("m", "moon_cat")];
  speaker.play(cat, CAT_EVENTS.star, outOfEarshot, sounds);
  expect(played).not.toHaveBeenCalled();
  speaker.play(cat, CAT_EVENTS.star | CAT_EVENTS.jumped, near, sounds);
  expect(played.mock.calls.map(([id]) => id)).toEqual(expect.arrayContaining(["arcade:m:star", "arcade:m:jumped"]));
});

it("sounds a note where the dancer is asked to step, and never clips", () => {
  for (let bar = 0; bar < BARS.moon_step; bar += 1) {
    const signal = renderBar("moon_step", bar);
    expect(signal.reduce((peak, value) => Math.max(peak, Math.abs(value)), 0)).toBeLessThan(1.6);
    for (const { tick } of ARROWS.filter((arrow) => Math.floor(arrow.tick / TICKS_PER_BAR) === bar)) {
      const at = Math.round(((tick % TICKS_PER_BAR) / TICKS_PER_SECOND) * SAMPLE_RATE);
      expect(signal.slice(at, at + SAMPLE_RATE / 20).some((value) => Math.abs(value) > 0.1)).toBe(true);
    }
  }
});
