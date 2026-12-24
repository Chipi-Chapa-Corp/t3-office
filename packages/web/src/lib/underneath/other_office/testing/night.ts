import type { Deed } from "@t3-office/protocol";
import { stepOff, stepOn } from "../echo.ts";
import { type Spot } from "../reach.ts";
import { HELD_OUT, readShift, type Shift } from "../riddles.ts";
import type { ShiftPlan, Stand } from "../shiftPlan.ts";
import { travelOf } from "../shiftPlan.ts";

export class Night {
  readonly deeds: Deed[] = [];
  clock = 1_000;

  constructor(readonly plan: ShiftPlan) {}

  get shift(): Shift {
    return readShift(this.deeds, new Set(this.deeds.map(({ who }) => who)), travelOf(this.plan), this.clock);
  }

  tell(what: string, who = "me"): void {
    this.deeds.push({ who, what, at: this.clock * 1000 });
  }

  wait(seconds: number): void {
    this.clock += seconds;
  }

  waitUntil(isTrue: (shift: Shift) => boolean, patience = 60): void {
    const until = this.clock + patience;
    while (!isTrue(this.shift)) {
      if (this.clock > until) throw new Error("It never happened");
      this.clock += 0.1;
    }
  }

  hold(stand: Stand | typeof HELD_OUT, seconds: number, who = "me"): void {
    this.tell(stepOn(stand), who);
    this.wait(seconds);
    this.tell(stepOff(stand), who);
  }
}

export const lengthOf = (way: readonly Spot[]): number => way.slice(1).reduce((sum, [across, out], i) => sum + Math.hypot(across - way[i]![0], out - way[i]![1]), 0);
