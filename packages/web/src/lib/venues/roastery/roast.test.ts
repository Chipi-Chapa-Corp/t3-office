import { describe, expect, it } from "vitest";
import { type Batch, colorOf, degreeAt, dropOf, heatAt, type Line, LINES, lineOf, load, PAPER, readBatch, turnGas, writeBatch } from "./roast.ts";

const WRITABLE = 64;

function follow(line: Line, late: (change: number) => number): Batch {
  let batch = load(1_766_620_000.123);
  for (const [i, { at, level }] of LINES[line].changes.entries()) {
    let seconds = Math.max(0.2, at + late(i));
    while (batch.changes.at(-1)!.level !== level) {
      batch = turnGas(batch, seconds, level > batch.changes.at(-1)!.level ? 1 : -1)!;
      seconds += 0.2;
    }
  }
  return batch;
}

describe("a roast", () => {
  it("survives being written down, however often the gas was turned", () => {
    let batch = load(1_766_620_000.123);
    for (let i = 0; i < 40; i += 1) batch = turnGas(batch, 1 + i * 1.1, i % 2 ? 1 : -1) ?? batch;
    for (const kept of [load(5), batch, { ...batch, dropped: 47.3 }]) {
      expect(writeBatch(kept).length).toBeLessThanOrEqual(WRITABLE);
      const again = readBatch({ work: writeBatch(kept) });
      expect(again).toMatchObject({ since: kept.since, dropped: kept.dropped });
      for (const seconds of [5, 20, 47]) expect(heatAt(again.changes, seconds)).toBeCloseTo(heatAt(kept.changes, seconds), 0);
    }
  });

  it("stays on the paper whatever is done to it", () => {
    for (const { changes } of Object.values(LINES)) for (let seconds = 0; seconds <= PAPER.seconds; seconds += 1) {
      expect(heatAt(changes, seconds)).toBeGreaterThanOrEqual(PAPER.low);
      expect(heatAt(changes, seconds)).toBeLessThanOrEqual(PAPER.high);
    }
  });

  it("goes from green over brown to black, and drops by itself when nobody comes back", () => {
    const { changes } = follow("house", () => 0);
    expect(degreeAt({ changes }, 5)).toBeLessThan(0.1);
    expect(degreeAt({ changes }, LINES.house.drops)).toBeCloseTo(1, 1);
    expect(degreeAt({ changes }, 64)).toBeGreaterThan(1.8);
    expect(colorOf(9)).toBe(colorOf(4));
    const batch = load(100);
    expect(dropOf(batch, 130)).toBeNull();
    expect(dropOf(batch, 400)).toBe(64);
  });
});

describe.each(Object.keys(LINES) as Line[])("the line of the %s", (line) => {
  it("can be drawn by a hand that is up to a second early or late", () => {
    for (const late of [() => 0, () => 0.9, () => -0.7, (i: number) => (i % 2 ? 0.9 : -0.7)]) expect(lineOf(follow(line, late), LINES[line].drops), String(late)).toBe(line);
  });

  it("is not drawn by accident, nor by a roast that stops half way", () => {
    const other = follow(line === "house" ? "ridge" : "house", () => 0);
    expect(lineOf(other, 45)).not.toBe(line);
    expect(lineOf(load(0), 45)).toBeNull();
    expect(lineOf(follow(line, () => 0), 25)).toBeNull();
    expect(lineOf(follow(line, (i) => i * 1.6), 46)).toBeNull();
  });
});
