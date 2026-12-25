import { expect, it } from "vitest";
import { isRunWon } from "./miniGameTypes.ts";

it.each([
  { score: 0, rivalScore: 0, isGoalReached: false, won: false },
  { score: 30, rivalScore: 0, isGoalReached: true, won: true },
  { score: 30, rivalScore: 40, isGoalReached: true, won: false },
  { score: 5, rivalScore: 5, isGoalReached: false, won: true },
])("a run of $score against $rivalScore, goal reached: $isGoalReached, is won: $won", ({ score, rivalScore, isGoalReached, won }) => {
  expect(isRunWon(score, rivalScore, isGoalReached)).toBe(won);
});
