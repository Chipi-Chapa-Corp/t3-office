import { describe, expect, it } from "vitest";
import { after, BALL, catchAt, FLIGHT, FULL, heatOf, HUGE, isPerfect, make, type Move, type Pie, readPie, SLICES, TOPPING_NAMES, writePie } from "./pie.ts";

const all = (pie: Pie, moves: readonly Move[]): Pie => moves.reduce((made, move) => make(made, move)!, pie);
const thrown = (times: number): Move[] => Array.from({ length: times }, () => ["throw", "catch"] as const).flat();
const margherita = all(BALL, [...thrown(FULL), "sauce", "cheese", "basil", "oven"]);
const heats = (pie: Pie) => Array.from({ length: SLICES }, (_, slice) => heatOf(pie, slice));

describe("a pizza", () => {
  it("survives being written down and read again, everything on it", () => {
    const loaded = after(make(after(all(BALL, [...thrown(3), ...TOPPING_NAMES, "oven"]), 7.5), "turn")!, 12.5);
    for (const pie of [BALL, margherita, loaded]) {
      expect(readPie({ work: writePie(pie) })).toEqual(pie);
      expect(writePie(pie).length).toBeLessThanOrEqual(64);
    }
  });

  it("gets wider with every clean catch, and one throw too many tears it", () => {
    expect(all(BALL, thrown(FULL)).size).toBe(FULL);
    expect(all(BALL, thrown(FULL + 1)).size).toBe(0);
  });

  it("shrinks when nobody catches it", () => {
    const flying = make(all(BALL, thrown(2)), "throw")!;
    expect(after(flying, FLIGHT)).toEqual(flying);
    expect(after(flying, FLIGHT * 2)).toMatchObject({ phase: "dough", size: 1 });
    expect([FLIGHT / 2, FLIGHT - 0.2, FLIGHT, FLIGHT + 0.15, FLIGHT + 0.3].map(catchAt)).toEqual([null, "catch", "clean", "catch", null]);
  });

  it("does not tear for hands that catch it exactly in time, and then it has no toppings and nothing but the sky above it", () => {
    let pie = all(BALL, thrown(FULL));
    while (pie.size < HUGE) pie = all(pie, ["throw", "clean"]);
    expect(make(all(BALL, thrown(FULL)), "sauce")).not.toBeNull();
    expect(make(all(BALL, [...thrown(FULL), "throw", "clean"]), "sauce")).toBeNull();
    expect(all(BALL, [...thrown(FULL), "throw", "clean", "throw", "catch"]).size).toBe(0);
  });

  it("takes no topping before it is wide enough, each only once, and is not thrown with toppings on", () => {
    expect(make(BALL, "sauce")).toBeNull();
    const laid = all(BALL, [...thrown(2), "sauce"]);
    expect(make(laid, "sauce")).toBeNull();
    expect(make(laid, "throw")).toBeNull();
    expect(make(all(BALL, thrown(2)), "oven")).toBeNull();
  });

  it("burns on the side of the fire unless somebody turns it", () => {
    const left = after(margherita, 17);
    expect(Math.max(...heats(left)) - Math.min(...heats(left))).toBeGreaterThan(0.7);
    expect(isPerfect(left)).toBe(false);
    const turned = after(make(after(margherita, 8.5), "turn")!, 8.5);
    expect(isPerfect(turned)).toBe(true);
    expect(isPerfect(after(turned, 15))).toBe(false);
  });

  it("has eight slices, and then there is new dough", () => {
    const board = make(after(margherita, 10), "out")!;
    const eaten = all(board, Array.from({ length: SLICES }, () => "eat" as const));
    expect(make(eaten, "eat")).toBeNull();
    expect(make(eaten, "again")).toEqual(BALL);
  });
});
