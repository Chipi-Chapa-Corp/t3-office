import { describe, expect, it } from "vitest";
import { BOOKS } from "./books.ts";
import { breakLines, LEAF_WIDTH, MARGIN, paginate } from "./page.ts";

const measure = (text: string) => text.length * 11;
const width = LEAF_WIDTH - MARGIN.side * 2;

describe("the pages one reads", () => {
  it.each(BOOKS)("print $title without losing a word", ({ text }) => {
    const leaves = paginate(text, measure);
    expect(leaves.flat().join(" ").replace(/\s+/g, " ")).toBe(text.trim().replace(/\s+/g, " "));
    expect(new Set(leaves.slice(0, -1).map((leaf) => leaf.length)).size).toBe(1);
    for (const line of leaves.flat()) expect(measure(line)).toBeLessThanOrEqual(width);
  });

  it("keep a word whole that is wider than the page", () => {
    expect(breakLines(`so ${"o".repeat(99)} long`, measure, width)).toEqual(["so", "o".repeat(99), "long"]);
  });
});
