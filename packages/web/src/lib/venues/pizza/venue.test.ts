import { describe, expect, it } from "vitest";
import { ROOM } from "../testing/stubRoom.ts";
import type { Room } from "../venue.ts";
import venue from "./venue.ts";

const roomOf = (halfWidth: number, back: number, doorX: number): Room => ({ ...ROOM, halfWidth, back, doorX, parts: [{ quad: { x0: -halfWidth, x1: halfWidth, z0: back, z1: ROOM.front }, low: 0, high: ROOM.height }] });
const ROOMS = [
  ["a corner shop", roomOf(3.76, -6.44, 2.48)],
  ["a narrow shop", roomOf(3.37, -6.44, -2.22)],
  ["a deep bistro", roomOf(4.04, -11.84, -2.5)],
  ["a wide restaurant", roomOf(6.34, -12.84, 3.9)],
] as const;

describe.each(ROOMS)("a pizzeria in %s", (_, room) => {
  const { pieces, moving, keeper } = venue.furnish(room);
  const found = (asset: string) => pieces.filter((piece) => piece.asset === asset);

  it("keeps the dough table within a step of the oven", () => {
    const [marble, oven] = [found("marble")[0]!, found("oven")[0]!];
    expect(marble.at[2] - oven.at[2]).toBeCloseTo(2.84, 1);
    expect(keeper!.at[2]).toBeLessThan(marble.at[2]);
  });

  it("stands wholly inside", () => {
    for (const { asset, at: [across, , out] } of [...pieces, ...Object.values(moving)]) {
      expect(Math.abs(across), asset).toBeLessThan(room.halfWidth);
      expect(out, asset).toBeLessThan(room.front);
      expect(out, asset).toBeGreaterThan(room.back);
    }
  });

  it("has a place to sit for every two metres of hall in front of the kitchen", () => {
    expect(found("dining_bench").length).toBeGreaterThanOrEqual(Math.max(1, Math.floor((-room.back - 6.44) / 2)));
  });
});
