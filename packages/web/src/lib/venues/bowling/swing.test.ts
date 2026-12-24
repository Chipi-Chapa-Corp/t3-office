import { FULL_RACK, readShot, Roll, ShotSchema } from "@t3-office/protocol/bowling";
import { describe, expect, it } from "vitest";
import { armAt, shotOf, type Stand, SWING } from "./swing.ts";

const STAND: Stand = { aside: 0, heading: 0, pace: 3, ball: 2 };

function pinsDown(stand: Partial<Stand>, released: number = SWING.best, wrist = 0): number {
  const roll = new Roll(readShot(shotOf({ ...STAND, ...stand }, released, wrist)), FULL_RACK);
  while (!roll.isOver) roll.advance();
  return FULL_RACK.length - roll.standing.length;
}

describe("the swing", () => {
  it("only ever makes throws the server accepts", () => {
    for (const aside of [-2, 0, 2]) for (const heading of [-1, 0, 1]) for (const released of [SWING.back, SWING.best, 9]) for (const wrist of [-3, 3]) {
      expect(ShotSchema.safeParse(shotOf({ aside, heading, pace: 9, ball: 0 }, released, wrist)).success).toBe(true);
    }
  });

  it("passes the lowest point when letting go is best", () => {
    expect(Math.abs(armAt(SWING.best))).toBeLessThan(0.05);
    expect(armAt(SWING.back)).toBeLessThan(-1.2);
  });

  it("rewards good timing and forgives a little", () => {
    const places = Array.from({ length: 9 }, (_, i) => -0.16 + i * 0.04);
    const mean = (released: number) => places.reduce((sum, aside) => sum + pinsDown({ aside }, released), 0) / places.length;
    const [best, close, late] = [mean(SWING.best), mean(SWING.best + 0.03), mean(SWING.until)];
    expect(best).toBeGreaterThan(8);
    expect(close).toBe(best);
    expect(late).toBeLessThan(best);
  });

  it("goes where the bowler looks and curves to the side the wrist turns to", () => {
    const end = (wrist: number, heading = 0) => {
      const roll = new Roll(readShot(shotOf({ ...STAND, heading }, SWING.best, wrist)), []);
      while (roll.ball.z < 12.5) roll.advance();
      return -roll.ball.x;
    };
    expect(end(0, 0.02)).toBeGreaterThan(0.2);
    expect(end(1)).toBeGreaterThan(0.12);
    expect(end(-1)).toBeLessThan(-0.12);
  });
});
