import { describe, expect, it } from "vitest";
import { canTake, contentOf, NOODLE_BATH } from "../ramen/recipe.ts";
import { cookedFor, donenessOf, type Made } from "./cooking.ts";

const steps = (...list: readonly (readonly [what: string, second: number])[]): Made => list.map(([what, second]) => ({ what, at: second * 1000 }));

describe("cooking", () => {
  it("goes on by the clock while something is on the heat, stops when it is off, and goes on from there", () => {
    const made = steps(["in", 10], ["salt", 12], ["out", 14], ["in", 100]);
    expect(cookedFor(made.slice(0, 2), NOODLE_BATH, 13_000)).toBe(3);
    expect(cookedFor(made.slice(0, 3), NOODLE_BATH, 90_000)).toBe(4);
    expect(cookedFor(made, NOODLE_BATH, 102_000)).toBe(6);
  });

  it("never runs backwards when the clock of a client is behind the server", () => {
    expect(cookedFor(steps(["in", 10]), NOODLE_BATH, 9_500)).toBe(0);
  });

  it("goes from raw over done to burnt and stays there", () => {
    const { done, burnt } = NOODLE_BATH;
    expect([0, done / 2, done, burnt, burnt * 9].map((seconds) => donenessOf(seconds, NOODLE_BATH))).toEqual([0, 0.5, 1, 2, 2]);
  });
});

describe("a bowl of ramen", () => {
  it("looks the same whatever order two cooks fill it in", () => {
    const [one, other] = [steps(["miso", 1], ["egg", 2], ["corn", 3]), steps(["miso", 1], ["corn", 2], ["egg", 3])];
    expect(contentOf(one).broth).toBe(contentOf(other).broth);
    expect(contentOf(one).fillings.toSorted()).toEqual(contentOf(other).fillings.toSorted());
  });

  it("keeps the first broth and one helping of everything when both cooks were quick", () => {
    expect(contentOf(steps(["miso", 1], ["shoyu", 1.1], ["egg", 2], ["egg", 2.1]))).toEqual({ broth: "miso", fillings: ["egg"] });
  });

  it("takes broth first, then each filling once", () => {
    expect([canTake([], "egg"), canTake([], "miso")]).toEqual([false, true]);
    const made = steps(["miso", 1], ["egg", 2]);
    expect([canTake(made, "shoyu"), canTake(made, "egg"), canTake(made, "corn"), canTake(made, "stone")]).toEqual([false, false, true, false]);
  });
});
