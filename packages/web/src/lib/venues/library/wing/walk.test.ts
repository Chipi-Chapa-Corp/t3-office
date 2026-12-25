import { describe, expect, it } from "vitest";
import { BOOKS } from "../books.ts";
import { SIDES } from "./plan.ts";
import { Tongue } from "./tongue.ts";
import { Walk } from "./walk.ts";

const tongue = new Tongue(BOOKS);
const EVERY_SIDE = Array.from({ length: SIDES }, (_, side) => side);
const signs = (walk: Walk) => EVERY_SIDE.map((side) => walk.wordOver(side));

function strollFrom(walk: Walk, steps: number, taste: number): Walk {
  for (let i = 0; i < steps; i += 1) {
    walk.turnTo((i + taste) % 4);
    walk.go((walk.back + 1 + ((i * taste) % 5)) % SIDES);
  }
  return walk;
}

function say(path: readonly string[], impatience: number): Walk {
  const walk = new Walk(tongue);
  for (const word of path) {
    const turn = tongue.pages(walk.path).findIndex((page) => page.some((offer) => offer.toLowerCase() === word.toLowerCase()));
    walk.turnTo(turn + tongue.pages(walk.path).length * impatience);
    walk.go(EVERY_SIDE.find((side) => side !== walk.back && walk.wordOver(side)!.toLowerCase() === word.toLowerCase())!);
  }
  return walk;
}

describe("a walk through the wing", () => {
  it("ends in the same room, turned the same way, for everybody who says the same words", () => {
    for (const taste of [1, 2, 3, 4]) {
      const walk = strollFrom(new Walk(tongue), 12, taste);
      const other = say(walk.path, 2);
      expect(other.path).toEqual(walk.path);
      expect(other.back).toBe(walk.back);
      expect(signs(other)).toEqual(signs(walk));
    }
  });

  it("hangs the last word over the way back, which takes it back", () => {
    const walk = strollFrom(new Walk(tongue), 5, 3);
    const before = walk.path;
    const [back, said] = [walk.back, walk.path.at(-1)];
    expect(walk.wordOver(back)).toBe(said);
    walk.unsay();
    expect(walk.path).toEqual(before.slice(0, -1));
  });

  it("shows through a doorway the very room one steps into", () => {
    const walk = strollFrom(new Walk(tongue), 4, 2);
    for (const side of EVERY_SIDE) {
      const beyond = walk.beyond(side)!;
      const other = say(walk.path, 0);
      other.go(side);
      expect(other.path.map((word) => word.toLowerCase())).toEqual(beyond.path.map((word) => word.toLowerCase()));
      expect(other.back).toBe(beyond.back);
    }
  });

  it("has no way back out of the first room but the ladder", () => {
    const walk = new Walk(tongue);
    expect(walk.beyond(walk.back)).toBeNull();
    expect(signs(walk).filter((word) => word === null)).toHaveLength(1);
  });
});
