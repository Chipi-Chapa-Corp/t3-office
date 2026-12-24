import { describe, expect, it } from "vitest";
import { emptyMatch, type MatchRecord, refusalOf, throwIn } from "./match.ts";
import { framesOf, isGameOver } from "./score.ts";
import type { ShotRecord } from "./shot.ts";

const ANN = { id: "ann", name: "Ann" };
const BOB = { id: "bob", name: "Bob" };
const GUTTER: ShotRecord = { acrossMm: 400, slopePer10000: 900, speedCm: 800, hookPer100: 0, ball: 2 };

function throwNext(match: MatchRecord, by: typeof ANN): MatchRecord {
  expect(refusalOf(match, by.id, match.freeAt)).toBeNull();
  return throwIn(match, by, GUTTER, match.freeAt);
}

describe("a match on a pair of lanes", () => {
  it("lets two people take turns, each on the other lane, and hands the turn over after a frame", () => {
    const first = throwNext(throwNext(emptyMatch(0), ANN), ANN);
    const second = throwNext(first, BOB);
    expect(second.throws.map((thrown) => thrown?.by)).toEqual(["ann", "bob"]);
    expect(refusalOf(second, "ann", second.freeAt)).toBe("not your turn");
    const third = throwNext(second, BOB);
    expect(refusalOf(third, "ann", third.freeAt)).toBeNull();
    expect(refusalOf(third, "bob", third.freeAt)).toBe("not your turn");
    expect(third.bowlers.map(({ rolls }) => rolls)).toEqual([[0, 0], [0, 0]]);
  });

  it("keeps the ball back until the pins stand", () => {
    const match = throwNext(emptyMatch(0), ANN);
    expect(refusalOf(match, "ann", match.freeAt - 1)).toBe("the pins are not ready");
  });

  it("does not wait forever for somebody who left", () => {
    let match = throwNext(throwNext(emptyMatch(0), ANN), ANN);
    match = throwNext(throwNext(match, BOB), BOB);
    expect(refusalOf(match, "bob", match.freeAt + 1_000)).toBe("not your turn");
    expect(refusalOf(match, "bob", match.freeAt + 46_000)).toBeNull();
  });

  it("ends after ten frames and starts again with the next ball", () => {
    let match = emptyMatch(0);
    for (let i = 0; i < 20; i += 1) match = throwNext(match, ANN);
    expect(isGameOver(match.bowlers[0]!.rolls)).toBe(true);
    expect(framesOf(match.bowlers[0]!.rolls)).toHaveLength(10);
    const next = throwNext(match, BOB);
    expect(next.bowlers).toEqual([{ ...BOB, rolls: [0] }]);
  });
});
