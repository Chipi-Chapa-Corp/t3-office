import { describe, expect, it } from "vitest";
import { LONGEST_WORK } from "../benches.ts";
import { type Card, type Played, readCard, replay, rollsAfter, type Seat, seatToThrow, throwNext, writeCard } from "./card.ts";
import { FULL_RACK } from "./roll.ts";
import { isGameOver } from "./score.ts";
import type { ShotRecord } from "./shot.ts";

const GUTTER: ShotRecord = { ball: 2, acrossMm: 400, slopePer10000: 900, speedCm: 800, hookPer100: 0 };
const LEAVING: ShotRecord = { ball: 0, acrossMm: 330, slopePer10000: 0, speedCm: 780, hookPer100: 0 };
const EXTREMES: readonly ShotRecord[] = [
  { ball: 0, acrossMm: -418, slopePer10000: -900, speedCm: 300, hookPer100: -3000 },
  { ball: 2, acrossMm: 418, slopePer10000: 900, speedCm: 1000, hookPer100: 3000 },
];

function play(shot: ShotRecord, earlier: Played | null = null): Played {
  const played = replay(throwNext(earlier, shot), earlier);
  while (!played.last.isOver) played.last.advance();
  return played;
}

describe("a score card", () => {
  it("says the whole game and the throw in one short line", () => {
    const card: Card = { rolls: [10, ...Array.from({ length: 19 }, () => 4)], shots: EXTREMES };
    const note = writeCard(card);
    expect(note.length).toBeLessThanOrEqual(LONGEST_WORK);
    expect(readCard(note)).toEqual(card);
  });

  it("is not read when somebody wrote nonsense", () => {
    for (const note of ["", "/", "12/zzzzzzzzz", "x/000000000", `${"1".repeat(21)}/000000000`]) expect(readCard(note)).toBeNull();
  });

  it("puts the second ball in front of the pins the first one left", () => {
    const first = play(LEAVING);
    const [down] = rollsAfter(first);
    expect(down).toBeGreaterThan(0);
    expect(down).toBeLessThan(FULL_RACK.length);
    const second = play(GUTTER, first);
    expect(second.last.pins).toHaveLength(FULL_RACK.length - down!);
    expect(rollsAfter(second)).toEqual([down, 0]);
    expect(replay(second.card).last.pins.map(({ body }) => [body.x, body.z])).toEqual(first.last.standing.map(({ x, z }) => [x, z]));
  });

  it("ends after ten frames and starts again with the next ball", () => {
    let played = play(GUTTER);
    for (let i = 1; i < 20; i += 1) played = play(GUTTER, played);
    expect(isGameOver(rollsAfter(played))).toBe(true);
    expect(throwNext(played, GUTTER)).toEqual({ rolls: [], shots: [GUTTER] });
  });
});

describe("whose turn it is", () => {
  const both = new Set(["ann", "bob", "eve"]);
  const ann = (rolls: number[], at: number): Seat => ({ by: "ann", at, rolls });
  const bob = (rolls: number[], at: number): Seat => ({ by: "bob", at, rolls });

  it("goes to the other one after a frame, not before", () => {
    expect(seatToThrow("ann", [ann([3], 5), bob([1, 2], 1)], both, 10)).toBe(0);
    expect(seatToThrow("bob", [ann([3], 5), bob([1, 2], 1)], both, 10)).toBeNull();
    expect(seatToThrow("bob", [ann([3, 4], 5), bob([1, 2], 1)], both, 10)).toBe(1);
    expect(seatToThrow("ann", [ann([3, 4], 5), bob([1, 2], 1)], both, 10)).toBeNull();
  });

  it("lets a second person in between two frames and nobody else", () => {
    expect(seatToThrow("bob", [ann([3], 5), null], both, 10)).toBeNull();
    expect(seatToThrow("bob", [ann([3, 4], 5), null], both, 10)).toBe(1);
    expect(seatToThrow("eve", [ann([3, 4], 5), bob([1, 2], 1)], both, 10)).toBeNull();
  });

  it("does not wait for somebody who left or fell asleep", () => {
    const seats = [ann([3, 4], 5), bob([1, 2], 1)];
    expect(seatToThrow("ann", seats, new Set(["ann"]), 10)).toBe(0);
    expect(seatToThrow("eve", seats, new Set(["ann", "eve"]), 10)).toBe(1);
    expect(seatToThrow("ann", seats, both, 60_000)).toBe(0);
    expect(seatToThrow("eve", seats, both, 60_000)).toBe(1);
  });
});
