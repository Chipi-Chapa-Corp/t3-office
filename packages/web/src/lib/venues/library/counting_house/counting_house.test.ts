import { beforeAll, describe, expect, it } from "vitest";
import { Rehearsal } from "../../../elsewhere/testing/rehearse.ts";
import { stubBrowser } from "../../../physics/testing/realModels.ts";
import { GIFTS, LINK_EVERY, LINKS, REST } from "./gifts.ts";
import COUNTING_HOUSE from "./place.ts";
import { ROOM } from "./plan.ts";

beforeAll(stubBrowser);

const chain = (evening: Rehearsal) => [...evening.shown].filter(([name, isShown]) => name.startsWith("link_") && isShown).length;
const ROUND_THE_DESKS = [-0.9, 1] as const;
const WAY = [
  { to: [-1.9, -0.55], verb: "Put a coal on the clerk's fire" },
  { to: [-0.7, -2.2], verb: "Fill the poor box" },
  { to: [-1.4, -2], verb: "Open the door to the carol" },
  { to: [-1.7, 2], verb: "Give the clerk the whole day" },
  { to: [1.1, -1.6], verb: "Send a boy for the big turkey" },
] as const;

describe("the counting house", () => {
  it("forges the chain while nobody gives, and breaks it with every gift", () => {
    const evening = new Rehearsal(COUNTING_HOUSE, "carol");
    expect(evening.verbs).not.toContain(WAY[0].verb);
    evening.wait(REST + LINK_EVERY * 6 + 1);
    expect(chain(evening)).toBe(6);
    evening.walk(...WAY[0].to);
    evening.press(WAY[0].verb);
    evening.wait(2);
    expect(chain(evening)).toBe(0);
    evening.wait(LINK_EVERY * LINKS * 2);
    expect(chain(evening)).toBe(LINKS);
  });

  it("asks for one thing at a time, in the order of the book, and ends with the feast", () => {
    const evening = new Rehearsal(COUNTING_HOUSE, "carol");
    for (const { to: [across, out], verb } of WAY) {
      expect(evening.shown.get("feast")).toBe(false);
      evening.wait(REST + 0.5);
      evening.walk(...ROUND_THE_DESKS);
      expect(evening.walk(across, out), verb).toBe(true);
      evening.press(verb);
    }
    expect(evening.log.slice(1).map(({ what }) => what)).toEqual([...GIFTS]);
    evening.wait(1);
    expect(evening.shown.get("feast")).toBe(true);
    expect(evening.shown.get("comforter")).toBe(false);
    expect(evening.sung.get("bells")).toBe(1);
  });

  it("is a room with walls and a way home", () => {
    const evening = new Rehearsal(COUNTING_HOUSE, "carol");
    for (const [across, out] of [[-9, 0], [-1.4, -9], [9, -1.6]] as const) {
      expect(evening.walk(across, out)).toBe(false);
      expect(Math.abs(evening.at[0])).toBeLessThan(ROOM.half);
      evening.walk(-0.6, 0.6);
    }
    expect(evening.walk(0.1, 2.3)).toBe(true);
    evening.press("Close the book");
    expect(evening.isLeft).toBe(true);
  });
});
