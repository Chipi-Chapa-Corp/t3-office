import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { stubBrowser } from "../../physics/testing/realModels.ts";
import { inQuad } from "../../world/plan.ts";
import { ROOM, stubRoom } from "../testing/stubRoom.ts";
import type { Vec } from "../../world/sculptor.ts";
import { LIBRARY_HALL } from "./hallPlan.ts";
import { angleOf, around, RAIL, SECRET, SHELF_FRONT } from "./rotunda.ts";
import library from "./venue.ts";

const PUSHED = 1000;
const AT_THE_DESK = around(0, 2);
const IN_THE_WAY = around(angleOf(SECRET), RAIL.radius - 0.3);

beforeAll(stubBrowser);
afterAll(() => {
  vi.unstubAllGlobals();
});

describe("the way behind the last shelf", () => {
  function walkThrough(work: string, steps: readonly Vec[]): string[] {
    const entered: string[] = [];
    const notes = { read: (name: string) => (name === "ladder" ? { id: name, by: "ann", at: PUSHED * 1000, work } : null), write: () => undefined };
    const living = library.run({ ...stubRoom(ROOM), notes, enter: (place) => entered.push(place) });
    steps.forEach((at, i) =>
      living.step({ dt: 0.05, clock: PUSHED + 10 + i * 0.05, hour: 12, day: 1, guests: [{ id: "ann", name: "Ann", at, facing: 0, seat: null, isYou: true }], passers: [], away: [], held: new Set() }),
    );
    return entered;
  }

  it("takes you along once, however long you stand in it, and again when you come back to it", () => {
    const opened = `${RAIL.to}>${SECRET}`;
    expect(walkThrough(opened, [AT_THE_DESK, IN_THE_WAY, IN_THE_WAY, IN_THE_WAY])).toEqual(["wing"]);
    expect(walkThrough(opened, [IN_THE_WAY, IN_THE_WAY, AT_THE_DESK, IN_THE_WAY])).toEqual(["wing", "wing"]);
    expect(walkThrough(`8>${RAIL.to}`, [AT_THE_DESK, IN_THE_WAY, IN_THE_WAY])).toEqual([]);
  });

  it("is as solid as every other shelf, right up to its books", () => {
    const isSolid = ([across, , out]: Vec) => LIBRARY_HALL.walls.some(({ quad }) => inQuad(quad, across, out));
    for (const aside of [-0.2, -0.1, 0, 0.1, 0.2]) {
      const straight = Math.cos(aside);
      expect(isSolid(around(angleOf(SECRET) + aside, (SHELF_FRONT + 0.15) / straight)), `behind the books at ${aside}`).toBe(true);
      expect(isSolid(around(angleOf(SECRET) + aside, (SHELF_FRONT - 0.15) / straight)), `before the books at ${aside}`).toBe(false);
    }
  });
});
