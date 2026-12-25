import type { Deed } from "@t3-office/protocol";
import { describe, expect, it } from "vitest";
import { Rehearsal } from "../../../elsewhere/testing/rehearse.ts";
import WINDOW_SEAT from "./place.ts";
import { ROOM } from "./plan.ts";
import { COMES, given, ROSE, SAT, stillSince } from "./stillness.ts";

const told = (what: string, at: number): Deed => ({ who: "you", what, at: at * 1000 });

describe("the window seat", () => {
  it("gives its things only to whoever stays, in their order", () => {
    const deeds = [told(SAT, 100)];
    const all = Object.keys(COMES) as (keyof typeof COMES)[];
    expect(all.map((gift) => given(gift, deeds, 101))).toEqual([0, 0, 0, 0]);
    expect(all.filter((gift) => given(gift, deeds, 100 + COMES.tea + 20) === 1)).toEqual(["robin", "tea"]);
    expect(all.map((gift) => given(gift, deeds, 1000))).toEqual([1, 1, 1, 1]);
    expect(all.map((gift) => given(gift, [...deeds, told(ROSE, 900)], 1000))).toEqual([0, 0, 0, 0]);
  });

  it("keeps counting when a second person joins, and starts again once everybody rose", () => {
    expect(stillSince([told(SAT, 100), told(SAT, 200)])).toBe(100);
    expect(stillSince([told(SAT, 100), told(ROSE, 300), told(SAT, 400)])).toBe(400);
  });

  it("is a room with walls and a way home", () => {
    const room = new Rehearsal(WINDOW_SEAT, "eyre");
    for (const [across, out] of [[9, 1], [0.5, -9], [0.5, 9]] as const) {
      expect(room.walk(across, out)).toBe(false);
      expect(Math.abs(room.at[0])).toBeLessThan(ROOM.half);
      room.walk(0.5, 1.4);
    }
    room.walk(-0.9, 1.9);
    room.press("Close the book");
    expect(room.isLeft).toBe(true);
  });
});
