import { describe, expect, it } from "vitest";
import { type Item, ITEMS, type Meal, takes } from "./meal.ts";
import { isMoonBowl, lineBetween, NIGHT, nightAt, nightSongBetween, readMoons, signsRead, WHOLE, writeMoons } from "./moon.ts";

const bowlOf = (items: readonly Item[]): Meal => ({ bowl: 0, items, mouthfuls: 0 });
const MOON = ["shoyu", "noodles", "seaweed", "egg"] as const;

describe("the bowl that is on no tablet", () => {
  it("is found by reading the curtain sign by sign, and a bowl always tells how far it got", () => {
    let meal = bowlOf([]);
    for (let read = 0; read < WHOLE; read += 1) {
      const next = ITEMS.find((item) => takes(meal, item) && signsRead(bowlOf([...meal.items, item])) === read + 1)!;
      meal = bowlOf([...meal.items, next]);
    }
    expect(isMoonBowl(meal)).toBe(true);
  });

  it("is lost with one wrong thing in it or the right things in the wrong order", () => {
    expect(signsRead(bowlOf(["shoyu", "noodles", "pork"]))).toBe(0);
    expect(signsRead(bowlOf([...MOON, "corn"]))).toBe(0);
    expect(signsRead(bowlOf(MOON.toReversed()))).toBe(0);
    expect(signsRead(bowlOf([]))).toBe(0);
  });

  it("brings a night that ends by itself, however late somebody walks in", () => {
    expect(nightAt(0)).toBe(0);
    expect(nightAt(NIGHT.seconds / 2)).toBe(1);
    expect(nightAt(NIGHT.seconds + 1)).toBe(0);
    expect(nightAt(Infinity)).toBe(0);
    expect(readMoons(writeMoons({ count: 7, seat: 3 }))).toEqual({ count: 7, seat: 3 });
  });

  it("answers every right sign with its own line of one song, and sings all of it at night", () => {
    const lines = [1, 2, 3, 4].map((read) => lineBetween(read, -1, 100).map(({ hertz }) => hertz));
    const night = nightSongBetween(-1, 100).filter(({ isLow }) => !isLow);
    expect(new Set(lines.map(String)).size).toBe(WHOLE);
    expect(night.slice(0, lines.flat().length).map(({ hertz }) => hertz)).toEqual(lines.flat());
    expect(lineBetween(0, -1, 100)).toEqual([]);
  });

  it("plays every note once, whatever the frame rate", () => {
    const played = Array.from({ length: 2000 }, (_, i) => nightSongBetween(i * 0.05 - 0.05, i * 0.05)).flat();
    expect(played).toEqual(nightSongBetween(-0.05, 1999 * 0.05));
  });
});
