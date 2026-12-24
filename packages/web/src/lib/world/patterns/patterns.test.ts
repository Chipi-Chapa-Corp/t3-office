import { expect, it } from "vitest";
import { householdUniforms, wakeHouseholds } from "../households.ts";
import { HABIT, HOUSEHOLDS } from "../windows.ts";
import { packPatterns, unpackPatterns } from "./patternPack.ts";
import { paintPatterns } from "./patterns.ts";
import { PICTURES, WEAVES } from "./sheet.ts";

const painted = paintPatterns();

function noiseAt(column: number, row: number): number {
  return painted.weaves[((WEAVES.noise * WEAVES.size + row) * WEAVES.size + column) * WEAVES.channels]!;
}

function coverAt(layer: number, column: number, row: number): number {
  return painted.pictures[((layer * PICTURES.size + row) * PICTURES.size + column) * PICTURES.channels + 3]!;
}

it("brings the paint from the build to the browser byte for byte", () => {
  const again = unpackPatterns(packPatterns(painted));
  expect(Buffer.compare(Buffer.from(again.weaves), Buffer.from(painted.weaves))).toBe(0);
  expect(Buffer.compare(Buffer.from(again.pictures), Buffer.from(painted.pictures))).toBe(0);
});

it("repeats the noise over a long wall without a seam", () => {
  const last = WEAVES.size - 1;
  const steps = Array.from({ length: WEAVES.size }, (_, row) => Math.abs(noiseAt(0, row) - noiseAt(last, row)));
  const inside = Array.from({ length: WEAVES.size }, (_, row) => Math.abs(noiseAt(255, row) - noiseAt(256, row)));
  expect(Math.max(...steps)).toBeLessThanOrEqual(Math.max(...inside) + 4);
});

it("leaves air at both sides of everything that stands in a room or on a sill", () => {
  for (const [layer, cell, from] of [[PICTURES.furnishings, PICTURES.size / 2, 0], [PICTURES.dressings, PICTURES.size / 4, PICTURES.size / 2]] as const) {
    for (let row = from; row < PICTURES.size; row += 1) {
      for (let left = 0; left < PICTURES.size; left += cell) expect(coverAt(layer, left, row) + coverAt(layer, left + cell - 1, row)).toBe(0);
    }
  }
});

function litShare(habit: number, night: number, hour: number): number {
  wakeHouseholds(night, hour, 0);
  const habits = householdUniforms.uHouseholds.value.image.data as Float32Array;
  return Array.from({ length: HOUSEHOLDS }, (_, i) => habits[(habit * HOUSEHOLDS + i) * 4]! > 0).filter(Boolean).length / HOUSEHOLDS;
}

it("lights the windows in the evening and lets only night owls stay up", () => {
  expect(litShare(HABIT.evening, 0, 0)).toBe(0);
  expect(litShare(HABIT.evening, 1, 0.38)).toBeGreaterThan(0.6);
  expect(litShare(HABIT.evening, 1, 0.72)).toBeGreaterThan(0.2);
  expect(litShare(HABIT.evening, 1, 0.72)).toBeLessThan(0.4);
  expect(litShare(HABIT.drowsyEvening, 1, 0.38)).toBeLessThan(litShare(HABIT.evening, 1, 0.38));
});
