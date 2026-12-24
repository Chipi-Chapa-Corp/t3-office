import { describe, expect, it } from "vitest";
import { LANE } from "./lane.ts";
import { FULL_RACK, Roll, ROLL_STEPS_PER_SECOND } from "./roll.ts";
import { framesOf, isGameOver, isTurnOver, pinsAwaiting } from "./score.ts";
import { readShot, type ShotRecord } from "./shot.ts";

const STRAIGHT: ShotRecord = { acrossMm: 0, slopePer10000: 0, speedCm: 780, hookPer100: 0, ball: 2 };

function play(shot: Partial<ShotRecord>, standing = FULL_RACK): Roll {
  const roll = new Roll(readShot({ ...STRAIGHT, ...shot }), standing);
  while (!roll.isOver) roll.advance();
  return roll;
}

describe("a bowling roll", () => {
  it("ends the same way every time", () => {
    const ends = [1, 2].map(() => play({ acrossMm: 47, hookPer100: 800 }).pins.map(({ body: { x, y, z, turnW } }) => [x, y, z, turnW]));
    expect(ends[0]).toEqual(ends[1]);
  });

  it("leaves every pin alone in the gutter", () => {
    const roll = play({ acrossMm: 400, slopePer10000: 700 });
    expect(roll.standing).toHaveLength(10);
    expect(roll.hitAt).toBeNull();
    expect(Math.abs(roll.ball.x)).toBeGreaterThan(LANE.halfWidth);
  });

  it("keeps everything between the walls and above the floor", () => {
    let [aside, lowest, furthest] = [0, 1, 0];
    for (const acrossMm of [-120, 0, 60, 210]) {
      const roll = new Roll(readShot({ ...STRAIGHT, acrossMm }), FULL_RACK);
      while (!roll.isOver) {
        roll.advance();
        for (const { body } of roll.pins) [aside, lowest, furthest] = [Math.max(aside, Math.abs(body.x)), Math.min(lowest, body.y), Math.max(furthest, body.z)];
      }
    }
    expect(aside).toBeLessThan(LANE.halfReach);
    expect(lowest).toBeGreaterThan(LANE.pitFloor + 0.015);
    expect(furthest).toBeLessThan(LANE.cushion);
  });

  it("never makes energy out of nothing", () => {
    const roll = new Roll(readShot({ ...STRAIGHT, acrossMm: 60 }), FULL_RACK);
    let [least, gained] = [Infinity, 0];
    while (!roll.isOver) {
      roll.advance();
      const all = [roll.ball, ...roll.pins.map(({ body }) => body)].reduce((sum, body) => sum + body.energy + (9.81 * body.y) / body.inverseMass, 0);
      if (roll.hitAt === null) continue;
      gained = Math.max(gained, all - least);
      least = Math.min(least, all);
    }
    expect(gained).toBeLessThan(1);
  });
});

describe("the score", () => {
  it("counts a perfect game, all spares and an open one", () => {
    expect(framesOf(Array(12).fill(10)).at(-1)!.total).toBe(300);
    expect(framesOf(Array(21).fill(5)).at(-1)!.total).toBe(150);
    expect(framesOf(Array(20).fill(4)).at(-1)!.total).toBe(80);
  });

  it("waits for the pins that a strike and a spare still earn", () => {
    expect(framesOf([10, 3]).map(({ total }) => total)).toEqual([null, null]);
    expect(framesOf([10, 3, 4]).map(({ total }) => total)).toEqual([17, 24]);
    expect(framesOf([6, 4, 5]).map(({ total }) => total)).toEqual([15, null]);
  });

  it("knows whose pins stand and when the last frame ends", () => {
    expect([isTurnOver([10]), isTurnOver([3]), isTurnOver([3, 7])]).toEqual([true, false, true]);
    expect([pinsAwaiting([]), pinsAwaiting([3]), pinsAwaiting([3, 7])]).toEqual([10, 7, 10]);
    const nine = Array(9).fill(10);
    expect(pinsAwaiting([...nine, 10])).toBe(10);
    expect(pinsAwaiting([...nine, 10, 4])).toBe(6);
    expect(pinsAwaiting([...nine, 4, 6])).toBe(10);
    expect([isGameOver([...nine, 4, 5]), isGameOver([...nine, 4, 6]), isGameOver([...nine, 4, 6, 1])]).toEqual([true, false, true]);
  });
});
