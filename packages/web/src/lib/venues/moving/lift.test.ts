import { describe, expect, it } from "vitest";
import { callLift, type LiftCall, liftDoors, liftHeight, readCall, writeCall } from "./lift.ts";

const FRAME = 1 / 60;
const up: LiftCall = { from: 0, to: 12, at: 100 };

describe("a lift", () => {
  it("brings people to the storey they asked for, gently enough to stand on, over any distance", () => {
    for (const call of [up, { from: 8, to: 4, at: 3 }, { from: 3.7, to: 4, at: 0 }]) {
      const way = Math.abs(call.to - call.from);
      let [last, pace] = [call.from, 0];
      for (let clock = call.at; clock < call.at + 20; clock += FRAME) {
        const height = liftHeight(call, clock);
        const next = (height - last) / FRAME;
        expect(Math.abs(next)).toBeLessThan(1.6);
        expect(Math.abs(next - pace) / FRAME).toBeLessThan(1.6);
        expect(Math.abs(height - call.from)).toBeLessThanOrEqual(way + 1e-9);
        [last, pace] = [height, next];
      }
      expect(liftHeight(call, call.at + 20)).toBeCloseTo(call.to, 6);
    }
  });

  it("never moves with open doors", () => {
    for (let clock = up.at; clock < up.at + 14; clock += FRAME) {
      if (liftDoors(up, clock) > 0 && clock > up.at + FRAME) expect(Math.abs(liftHeight(up, clock) - liftHeight(up, clock - FRAME))).toBeLessThan(1e-3);
    }
    expect(liftDoors(up, up.at + 20)).toBe(1);
  });

  it("turns round where it is when somebody calls it on the way", () => {
    const clock = up.at + 5;
    const back = callLift(up, 0, clock);
    expect(liftHeight(back, clock)).toBe(liftHeight(up, clock));
    const heard = readCall(writeCall(back), back.at);
    expect(liftHeight(heard, clock + 30)).toBe(0);
    expect(Math.abs(liftHeight(heard, clock) - liftHeight(up, clock))).toBeLessThan(0.001);
  });
});
