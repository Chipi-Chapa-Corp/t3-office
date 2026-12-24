import { describe, expect, it } from "vitest";
import { Rehearsal } from "../../elsewhere/testing/rehearse.ts";
import { MODELS } from "./models.ts";
import { BESIDE_YOURS, LIFT, ROOM, TUBE_AT, URN } from "./office.ts";
import place from "./place.ts";
import { aroundAt, FIRST_ORDER, PATIENCE, readShift, SLIPS, tubeFor } from "./post.ts";

const AT_THE_TUBES = -12.4;
const slipOf = ({ log }: Rehearsal) => readShift(log).slip;

function toTheDesk(): Rehearsal {
  const rehearsal = new Rehearsal(place, "party1");
  rehearsal.walk(1.6, 11);
  rehearsal.walk(1.6, -11);
  return rehearsal;
}

function sortThePost(rehearsal: Rehearsal): void {
  for (let slip = 0; slip < FIRST_ORDER; slip += 1) {
    rehearsal.walk(TUBE_AT[tubeFor(SLIPS[slip]!, aroundAt(slip, true))!], AT_THE_TUBES);
    rehearsal.press("Send");
    expect(slipOf(rehearsal)).toBe(slip + 1);
  }
}

const lookBack = (rehearsal: Rehearsal) => rehearsal.walk(rehearsal.at[0], rehearsal.at[2] + 0.4);
const lookAhead = (rehearsal: Rehearsal) => rehearsal.walk(rehearsal.at[0], rehearsal.at[2] - 0.4);

describe("the shift on foot", () => {
  it("is worked from the first slip to the lift", () => {
    const rehearsal = toTheDesk();
    sortThePost(rehearsal);
    rehearsal.wait(PATIENCE.still + 0.2);
    expect(slipOf(rehearsal)).toBe(FIRST_ORDER + 1);
    lookBack(rehearsal);
    rehearsal.wait(1);
    expect(slipOf(rehearsal)).toBe(FIRST_ORDER + 2);
    lookAhead(rehearsal);
    rehearsal.wait(PATIENCE.ignore + 0.2);
    expect(slipOf(rehearsal)).toBe(FIRST_ORDER + 3);
    rehearsal.walk(URN[0] - 1, URN[2]);
    rehearsal.press("Take a cup");
    rehearsal.walk(BESIDE_YOURS[0], -10.1);
    rehearsal.press("Set it down");
    rehearsal.wait(4);
    rehearsal.walk(-ROOM.halfWidth + 1, LIFT.out);
    rehearsal.walk(-ROOM.halfWidth - 1.2, LIFT.out, () => rehearsal.wentTo !== null || rehearsal.isLeft);
    expect(rehearsal.wentTo === "other_office" || rehearsal.isLeft).toBe(true);
    expect([...rehearsal.models].filter((asset) => !(asset in MODELS))).toEqual([]);
  });

  it("returns a slip from the wrong tube as often as it is sent there", () => {
    const rehearsal = toTheDesk();
    rehearsal.walk(TUBE_AT[0], AT_THE_TUBES);
    for (let i = 0; i < 600; i += 1) rehearsal.press("Send");
    expect(rehearsal.log).toHaveLength(0);
    sortThePost(rehearsal);
  });

  it("starts the waiting again for whoever looks round, and never ends it", () => {
    const rehearsal = toTheDesk();
    sortThePost(rehearsal);
    rehearsal.wait(PATIENCE.still + 0.2);
    lookBack(rehearsal);
    rehearsal.wait(1);
    lookAhead(rehearsal);
    rehearsal.wait(PATIENCE.ignore / 2);
    lookBack(rehearsal);
    rehearsal.wait(3);
    expect(slipOf(rehearsal)).toBe(FIRST_ORDER + 2);
    lookAhead(rehearsal);
    rehearsal.wait(PATIENCE.ignore + 0.2);
    expect(slipOf(rehearsal)).toBe(FIRST_ORDER + 3);
  });

  it("keeps the lift shut while there is work", () => {
    const rehearsal = toTheDesk();
    rehearsal.walk(-ROOM.halfWidth + 1, LIFT.out);
    expect(rehearsal.walk(-ROOM.halfWidth - 1.2, LIFT.out)).toBe(false);
  });
});
