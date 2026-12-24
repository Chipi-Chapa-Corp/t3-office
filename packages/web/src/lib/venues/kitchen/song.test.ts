import { describe, expect, it } from "vitest";
import { type Song, tonesBetween } from "./song.ts";

const SONG: Song = { steps: [0, null, 7, 12], beat: 0.25, root: 220, bar: 4, bass: [-12, -5] };

describe("a song in a kitchen", () => {
  it("plays every note once, whatever the frame rate", () => {
    for (const frame of [0.011, 0.05, 0.4]) {
      const played = Array.from({ length: Math.ceil(9 / frame) }, (_, i) => tonesBetween(SONG, (i - 1) * frame, i * frame, 6)).flat();
      expect(played).toEqual(tonesBetween(SONG, -frame, 9, 6));
    }
  });

  it("starts with its first note, repeats, changes the bass from bar to bar, and stops in time", () => {
    const tones = tonesBetween(SONG, -1, 100, 2);
    expect(tones.map(({ hertz }) => Math.round(hertz))).toEqual([220, 110, 330, 440, 220, 165, 330, 440]);
    expect(tonesBetween(SONG, 2, 100, 2)).toEqual([]);
  });
});
