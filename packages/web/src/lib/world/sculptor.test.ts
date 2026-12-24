import { describe, expect, it } from "vitest";
import { Sculptor } from "./sculptor.ts";

const GREEN = 0x34572c;

describe("a sculpted round shape", () => {
  it("closes every ring of a tube with the corner it began with", () => {
    const m = new Sculptor();
    m.tube([[0, 0, 0], [0, 1, 0], [0, 2, 0]], [0.3, 0.2, 0.1], 6, () => GREEN);
    const { position, index } = m.build();
    expect(position.length / 4).toBe(3 * 6);
    expect(index.length).toBe(2 * 6 * 2 * 3);
  });

  it("ends a ball in one point above and one below", () => {
    const m = new Sculptor();
    m.dome([0, 0, 0], [1, 1, 1], 4, 8, () => GREEN);
    const { position, index } = m.build();
    expect(position.length / 4).toBe(3 * 8 + 2);
    expect(index.length).toBe((2 * 8 * 2 + 2 * 8) * 3);
  });
});
