import { describe, expect, it } from "vitest";
import { choose, descend, oddityOf, pushShelf, RIGHT_ANSWERS, rightWay, type Way } from "./descent.ts";
import { ALL_ODDITIES, furnish, type Glance, ODDITIES, OBVIOUS } from "./oddities.ts";
import { ROOM, RUN, STAIR, STOREY } from "./sizes.ts";

const COPIES = Array.from({ length: 300 }, (_, i) => `party${i}`);
const glance: Glance = { clock: 100.5, you: [1.2, 1.6, -0.7] };
const other = (way: Way): Way => (way === "down" ? "up" : "down");

function play(copy: string, answer: (right: Way, turn: number) => Way, most: number) {
  const deeds = [{ what: pushShelf, at: 1 }, { what: choose("down", 0), at: 2 }];
  for (let landing = descend(copy, deeds); landing.streak < RIGHT_ANSWERS && landing.turn < most; landing = descend(copy, deeds)) {
    deeds.push({ what: choose(answer(rightWay(landing.oddity), landing.turn), landing.turn), at: landing.turn + 2 });
  }
  return { deeds, landing: descend(copy, deeds) };
}

describe("the cellar that is all there is", () => {
  it("is solved by whoever sees what is wrong, in seven answers, for every party", () => {
    for (const copy of COPIES) expect(play(copy, (right) => right, 50).landing).toMatchObject({ streak: RIGHT_ANSWERS, turn: RIGHT_ANSWERS + 1 });
  });

  it("can still be solved after any number of wrong answers", () => {
    for (const copy of COPIES.slice(0, 40)) {
      const { landing } = play(copy, (right, turn) => (turn < 60 ? other(right) : right), 200);
      expect(landing).toMatchObject({ streak: RIGHT_ANSWERS, turn: 60 + RIGHT_ANSWERS });
    }
  });

  it("is not solved by always walking on, nor by always turning back", () => {
    for (const way of ["down", "up"] as const) {
      for (const copy of COPIES) expect(play(copy, () => way, 60).landing.streak).toBeLessThan(RIGHT_ANSWERS);
    }
  });

  it("shows the usual room first, then something nobody can miss, then the usual room again", () => {
    for (const copy of COPIES) {
      expect(oddityOf(copy, 0)).toBeNull();
      expect(OBVIOUS).toContain(oddityOf(copy, 1));
      expect(oddityOf(copy, 2)).toBeNull();
    }
  });

  it("counts one answer for each landing, however many friends give one at once", () => {
    const deeds = [pushShelf, choose("down", 0), choose("down", 0), choose("up", 0)].map((what, at) => ({ what, at }));
    expect(descend("party", deeds).turn).toBe(1);
  });

  it("changes something to be seen in every odd room", () => {
    const usual = JSON.stringify(furnish(null, glance));
    for (const oddity of ALL_ODDITIES) expect(JSON.stringify(furnish(oddity, glance)), oddity).not.toBe(usual);
    expect(Object.keys(ODDITIES).length).toBeGreaterThanOrEqual(16);
  });

  it("has storeys that lie apart by exactly one flight, so that nobody notices the step from one to the next", () => {
    expect(STOREY.out).toBeCloseTo(ROOM.halfDepth * 2 + RUN);
    expect(STOREY.down).toBe(STAIR.drop);
    expect(STAIR.drop / STAIR.steps).toBeLessThan(0.25);
  });
});
