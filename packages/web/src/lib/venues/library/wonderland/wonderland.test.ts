import { describe, expect, it } from "vitest";
import { Rehearsal } from "../../../elsewhere/testing/rehearse.ts";
import WONDERLAND from "./place.ts";
import { GARDEN, HALL, LITTLE, ROSES, TABLE } from "./plan.ts";
import { SCALES, TAKES } from "./size.ts";

const { small } = SCALES;
const inTheHall = () => new Rehearsal(WONDERLAND, "alice");
const toTable = (hall: Rehearsal, scale = 1) => hall.walk(0, (TABLE.at[2] + 0.9) * scale);

function drink(hall: Rehearsal): void {
  hall.press("Drink me");
  hall.wait(TAKES + 0.5);
}

describe("the hall that changes its size", () => {
  it("keeps you at the same tile of the floor while you shrink", () => {
    const hall = inTheHall();
    toTable(hall);
    const before = hall.at;
    drink(hall);
    expect(hall.at[0]).toBeCloseTo(before[0] * small, 1);
    expect(hall.at[2]).toBeCloseTo(before[2] * small, 1);
  });

  it("holds you between its walls in every size", () => {
    for (const bites of [[], ["Drink me"], ["Eat me"]]) {
      const hall = inTheHall();
      toTable(hall);
      for (const bite of bites) hall.press(bite);
      hall.wait(TAKES + 0.5);
      const scale = bites[0] === "Drink me" ? small : bites[0] === "Eat me" ? SCALES.large : 1;
      expect(hall.walk(HALL.half * scale + 3, 1.5 * scale)).toBe(false);
      expect(hall.at[0]).toBeLessThan(HALL.half * scale);
      hall.walk(0, 2 * scale);
      expect(hall.walk(0, HALL.front * scale + 3)).toBe(false);
      expect(hall.at[2]).toBeLessThan(HALL.front * scale);
    }
  });

  it("can never be stuck: without the key the cake brings you back to it", () => {
    const hall = inTheHall();
    toTable(hall);
    drink(hall);
    expect(hall.verbs).not.toContain("Take the golden key");
    hall.walk(0, (TABLE.at[2] + 0.22) * small);
    hall.press("Eat me");
    hall.wait(TAKES + 0.5);
    toTable(hall);
    hall.press("Take the golden key");
    expect(hall.verbs).not.toContain("Take the golden key");
  });

  it("opens the garden to whoever is small and has the key, and lets the roses be painted", () => {
    const hall = inTheHall();
    toTable(hall);
    hall.press("Take the golden key");
    drink(hall);
    const door = [LITTLE.x * small, (HALL.back + 0.1) * small] as const;
    hall.walk(LITTLE.x * small, -2.6 * small);
    hall.walk(...door);
    hall.press("Look behind the curtain");
    expect(hall.walk(door[0], GARDEN.front * small - 2)).toBe(false);
    hall.press("Unlock the little door");
    hall.wait(3);
    expect(hall.walk(door[0], GARDEN.front * small - 2)).toBe(true);
    const [x, , z] = ROSES[0]!;
    hall.walk(x * small + 1.4, z * small + 0.4);
    hall.press("Paint this rose red");
    expect(hall.log.at(-1)!.what).toMatch(/^rose \d+$/);
  });
});
