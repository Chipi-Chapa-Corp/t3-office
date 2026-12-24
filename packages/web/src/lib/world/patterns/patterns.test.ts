import { expect, it } from "vitest";
import { householdUniforms, wakeHouseholds } from "../households.ts";
import { HABIT, HOUSEHOLDS } from "../windows.ts";
import { packSheet, unpackSheet } from "./patternPack.ts";
import { paintPatterns } from "./patterns.ts";
import { PICTURES, SHEET_NAMES, SHEETS, WEAVES } from "./sheet.ts";

const LARGEST_COMPRESSED_FILE = 4 * 1024 * 1024;
const painted = paintPatterns();

function weaveAt(layer: number, along: number, across: number, isRow: boolean): readonly [tone: number, edge: number] {
  const [column, row] = isRow ? [across, along] : [along, across];
  const at = ((layer * WEAVES.size + row) * WEAVES.size + column) * WEAVES.channels;
  return [painted.weaves[at]!, painted.weaves[at + 1]!];
}

const LINE = Array.from({ length: WEAVES.size }, (_, spot) => spot);

function coverAt(layer: number, column: number, row: number): number {
  return painted.pictures[((layer * PICTURES.size + row) * PICTURES.size + column) * PICTURES.channels + 3]!;
}

it("brings the paint from the build to the browser byte for byte", () => {
  for (const name of SHEET_NAMES) {
    const packed = packSheet(SHEETS[name], painted[name]);
    expect(packed.length).toBeLessThanOrEqual(LARGEST_COMPRESSED_FILE);
    expect(Buffer.compare(Buffer.from(unpackSheet(SHEETS[name], packed)), Buffer.from(painted[name]))).toBe(0);
  }
});

it.each(["noise", "slate", "ivy"] as const)("repeats %s without a sharper step than it has inside", (name) => {
  const largestStep = (from: number, to: number, isRow: boolean) => Math.max(...LINE.map((across) => Math.abs(weaveAt(WEAVES[name], from, across, isRow)[0] - weaveAt(WEAVES[name], to, across, isRow)[0])));
  for (const isRow of [false, true]) {
    const inside = Math.max(...LINE.slice(1).map((along) => largestStep(along - 1, along, isRow)));
    expect(largestStep(WEAVES.size - 1, 0, isRow)).toBeLessThanOrEqual(inside + 4);
  }
});

it.each(["brick", "stone", "tiles", "clapboard", "planks"] as const)("keeps a piece of %s that crosses the repeat in one piece", (name) => {
  for (const isRow of [false, true]) {
    const broken = LINE.filter((across) => {
      const [[tone, edge], [nextTone, nextEdge]] = [weaveAt(WEAVES[name], WEAVES.size - 1, across, isRow), weaveAt(WEAVES[name], 0, across, isRow)];
      return Math.abs(tone - nextTone) > 4 && Math.max(edge, nextEdge) < 64;
    });
    expect(broken.length / WEAVES.size).toBeLessThanOrEqual(1 / 16);
  }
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
