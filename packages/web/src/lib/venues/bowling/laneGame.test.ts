import type { Bench } from "@t3-office/protocol";
import type { ShotRecord } from "@t3-office/protocol/bowling";
import { describe, expect, it } from "vitest";
import { LaneGame } from "./laneGame.ts";

const STRAIGHT: ShotRecord = { ball: 2, acrossMm: 60, slopePer10000: 0, speedCm: 780, hookPer100: 0 };
const GUTTER: ShotRecord = { ...STRAIGHT, acrossMm: 400, slopePer10000: 900 };
const FRAME = 1 / 60;
const BOTH = new Set(["ann", "bob"]);

class Alley {
  readonly notes: (Bench | null)[] = [null, null];
  readonly game = new LaneGame();
  clock = 1000;

  wait(seconds: number, ...others: LaneGame[]): void {
    for (const until = this.clock + seconds; this.clock < until; this.clock += FRAME) for (const game of [this.game, ...others]) game.step(this.notes, this.clock);
  }

  throw(by: string, shot: ShotRecord): void {
    const seat = this.game.seatFor(by, BOTH)!;
    this.notes[seat] = { id: `lane-${seat}`, by, at: this.clock * 1000, work: this.game.noteOf(seat, by, shot) };
  }
}

describe("a lane that two people share", () => {
  it("shows the same pins to somebody who came in the middle of the throw", () => {
    const alley = new Alley();
    alley.wait(0.1);
    alley.throw("ann", { ...STRAIGHT, acrossMm: 250 });
    alley.wait(1.9);
    const late = new LaneGame();
    alley.wait(4, late);
    expect(late.roll!.pins.map(({ body }) => [body.x, body.y, body.z])).toEqual(alley.game.roll!.pins.map(({ body }) => [body.x, body.y, body.z]));
    expect(late.seats).toEqual(alley.game.seats);
  });

  it("gives the ball to one person at a time and only when the pins stand", () => {
    const alley = new Alley();
    alley.wait(0.1);
    alley.throw("ann", GUTTER);
    alley.wait(2);
    expect(alley.game.seatFor("ann", BOTH)).toBeNull();
    alley.wait(12);
    expect([alley.game.seatFor("ann", BOTH), alley.game.seatFor("bob", BOTH)]).toEqual([0, null]);
    alley.throw("ann", GUTTER);
    alley.wait(14);
    expect(alley.game.seatFor("bob", BOTH)).toBe(1);
    alley.throw("bob", GUTTER);
    alley.wait(14);
    expect([alley.game.seatFor("ann", BOTH), alley.game.seatFor("bob", BOTH)]).toEqual([null, 1]);
    expect(alley.game.seats.map((seat) => seat!.rolls)).toEqual([[0, 0], [0]]);
  });
});
