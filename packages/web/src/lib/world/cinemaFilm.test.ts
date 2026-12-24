import { describe, expect, it } from "vitest";
import { FILM_SECONDS, houseLightDuring, showTime } from "./cinemaFilm.ts";

describe("an evening at the cinema", () => {
  it("dims the hall when the film starts and lights it again by the time the film is over", () => {
    expect(houseLightDuring(0)).toBe(1);
    expect(houseLightDuring(5)).toBeLessThan(0.1);
    expect(houseLightDuring(FILM_SECONDS / 2)).toBeLessThan(0.1);
    expect(houseLightDuring(FILM_SECONDS)).toBe(1);
  });

  it("never jumps: neighbouring moments look alike, also from one show to the next", () => {
    for (let clock = 0; clock < 400; clock += 0.1) {
      expect(Math.abs(houseLightDuring(showTime(clock + 0.1)) - houseLightDuring(showTime(clock)))).toBeLessThan(0.05);
    }
  });

  it("starts the next film by itself after an interval", () => {
    const starts = Array.from({ length: 600 }, (_, clock) => clock).filter((clock) => clock > 0 && showTime(clock) < showTime(clock - 1));
    expect(starts.length).toBeGreaterThan(5);
    expect(starts[1]! - starts[0]!).toBeGreaterThan(FILM_SECONDS);
  });
});
