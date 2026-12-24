import * as THREE from "three";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { stubBrowser } from "../../physics/testing/realModels.ts";
import { BOOKS } from "./books.ts";
import { breakLines, LEAF_WIDTH, MARGIN, OpenBook, paginate } from "./page.ts";

const measure = (text: string) => text.length * 11;
const width = LEAF_WIDTH - MARGIN.side * 2;

beforeAll(stubBrowser);
afterAll(() => {
  vi.unstubAllGlobals();
});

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

  it("lie where the book lies, even if nobody opens it until long after the room was built", () => {
    const book = new OpenBook([1, 2, 3], 0, 0, 0.5);
    const room = new THREE.Group();
    room.position.set(10, 0, 0);
    room.add(book.root);
    room.updateMatrixWorld(true);
    book.show("the first page", () => undefined);
    const [page] = book.root.children;
    expect(new THREE.Vector3().setFromMatrixPosition(page!.matrixWorld).toArray()).toEqual([11, 2, 3]);
  });
});
