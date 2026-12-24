import { describe, expect, it } from "vitest";
import { DESKS } from "../congregation/hall.ts";
import { ANSWER, QUESTION } from "../motif.ts";
import { TONES } from "./melody.ts";
import { aroundAt, done, FIRST_CLAIM, FIRST_ORDER, obey, PATIENCE, readShift, SLIPS, TOWARDS_THE_TUBES, tubeFor } from "./post.ts";

const DT = 1 / 60;
const told = (...what: string[]) => what.map((deed, i) => ({ what: deed, at: i * 1000 }));

describe("the post of the shift", () => {
  it("comes from the desk beside the one the congregation gave you", () => {
    expect(SLIPS.flatMap(({ lines }) => [...lines])).toContain(`DESK ${DESKS.length}`);
  });

  it("has exactly one tube for every slip that is posted, by day and by night", () => {
    for (const isNight of [true, false]) {
      SLIPS.forEach((slip, i) => expect(tubeFor(slip, aroundAt(i, isNight)) === null).toBe(i >= FIRST_ORDER));
    }
  });

  it("says the same words twice and wants another answer, because somebody sat down", () => {
    const [empty, taken] = [FIRST_CLAIM + 2, FIRST_CLAIM + 3];
    expect(SLIPS[empty]!.lines).toEqual(SLIPS[taken]!.lines);
    expect(tubeFor(SLIPS[empty]!, aroundAt(empty, true))).not.toBe(tubeFor(SLIPS[taken]!, aroundAt(taken, true)));
  });

  it("plays the question with the first four slips and the answer with the next", () => {
    const tones = SLIPS.slice(0, FIRST_CLAIM).map((slip, i) => TONES[tubeFor(slip, aroundAt(i, true))!]);
    expect(tones).toEqual([...QUESTION, ...ANSWER].map(({ midi }) => midi));
  });

  it("moves on by the next slip only, however often and by whomever it is told", () => {
    expect(readShift(told(done(0), done(0), done(2), done(1))).slip).toBe(2);
    expect(readShift(told(...SLIPS.map((_, i) => done(i)), done(3))).isOver).toBe(true);
  });
});

describe("doing what the slip says", () => {
  const hold = (order: "still" | "look" | "ignore", seconds: number, conduct: { speed: number; turn: number }, from = 0) => {
    let share = from;
    for (let left = seconds; left > 0; left -= DT) share = obey(order, share, { ...conduct, dt: DT });
    return share;
  };
  const [ahead, behind] = [{ speed: 0, turn: TOWARDS_THE_TUBES }, { speed: 0, turn: 0 }];

  it("counts standing still, and starts again after a step", () => {
    expect(hold("still", PATIENCE.still + 0.1, ahead)).toBe(1);
    expect(hold("still", 0.1, { ...ahead, speed: 2 }, 0.9)).toBe(0);
  });

  it("knows a look over the shoulder from none", () => {
    expect(hold("look", 1, behind)).toBe(1);
    expect(hold("look", 1, ahead)).toBe(0);
    expect(hold("ignore", PATIENCE.ignore + 0.1, ahead)).toBe(1);
    expect(hold("ignore", 0.1, behind, 0.9)).toBe(0);
  });
});
