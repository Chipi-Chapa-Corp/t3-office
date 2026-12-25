import { describe, expect, it } from "vitest";
import { bakeVenue } from "../../../../bake/bakeVenue.ts";
import { Rehearsal } from "../../elsewhere/testing/rehearse.ts";
import { openParcel } from "../../world/parcel.ts";
import { MODELS } from "./models.ts";
import place from "./place.ts";
import { Reach, type Spot } from "./reach.ts";
import { collideSheet, planShift, quadOf, type ShiftPlan, solid, type Stand, TYPISTS } from "./shiftPlan.ts";
import { digBelow, readSketch } from "./sketch.ts";
import { imagineOffice } from "./testing/offices.ts";

const { solids } = openParcel(bakeVenue(MODELS));

class Clerk {
  readonly plan: ShiftPlan;
  readonly rehearsal: Rehearsal;
  readonly #ways: Reach;

  constructor(seed: number) {
    const brief = place.brief(imagineOffice(seed));
    this.plan = planShift(digBelow(readSketch(brief)));
    this.rehearsal = new Rehearsal(place, "party", brief, solids);
    const { walls, fittings, furniture, office, extent } = this.plan;
    this.#ways = new Reach(extent, [...[...walls.map(quadOf), ...fittings].map(solid), ...[...furniture, ...office.desks].flatMap(collideSheet)]);
  }

  go(to: Spot): void {
    const [x, , z] = this.rehearsal.at;
    for (const [across, out] of [...this.#ways.wayTo(to, [x, z]).filter((_, i) => i % 3 === 0), to]) this.rehearsal.walk(across, out);
    const [across, , out] = this.rehearsal.at;
    expect(Math.hypot(across - to[0], out - to[1]), `on the way to ${to} at ${across.toFixed(2)}, ${out.toFixed(2)}`).toBeLessThan(0.35);
  }

  hold(stand: Stand, seconds: number): void {
    this.go(this.plan.stands[stand]);
    this.rehearsal.wait(seconds);
  }

  pressWhenOffered(verb: string, seconds: number): void {
    for (let waited = 0; waited < seconds && !this.rehearsal.verbs.includes(verb); waited += 0.1) this.rehearsal.wait(0.1);
    this.rehearsal.press(verb);
  }

  push(across: number, seconds: number): void {
    const { rehearsal } = this;
    const until = rehearsal.clock + seconds;
    rehearsal.walk(across, 0, () => rehearsal.clock > until);
  }

  passGate(gate: number, seconds: number): void {
    const at = this.plan.gates[gate]!;
    this.go([at - 0.7, 0]);
    this.push(at + 0.9, seconds);
    expect(this.rehearsal.at[0], `gate ${gate}`).toBeGreaterThan(at + 0.5);
  }
}

describe("walking through the other office", () => {
  it("has walls that hold, and gates that nobody passes alone", () => {
    const clerk = new Clerk(20);
    const { plan, rehearsal } = clerk;
    clerk.push(plan.gates[0] + 1, 6);
    expect(rehearsal.at[0]).toBeLessThan(plan.gates[0]);
    const across = Array.from({ length: 40 }, (_, i) => 2 + i * 0.2).find((at) => plan.office.rooms.every(({ door }) => at < door[0] - 0.8 || at > door[1] + 0.8))!;
    clerk.go([across, 0]);
    const from = rehearsal.clock;
    rehearsal.walk(across, plan.office.half + 4, () => rehearsal.clock > from + 6);
    const [x, , z] = rehearsal.at;
    expect(plan.office.rooms.filter(({ quad }) => x > quad.x0 && x < quad.x1 && z > quad.z0 && z < quad.z1)).toEqual([]);
    expect(z).toBeLessThan(plan.office.half + 1);
  });

  it.each([0, 3, 12, 20])("lets one person and their echoes through office %i on foot, up to the Ticket and down to the train", (seed) => {
    const clerk = new Clerk(seed);
    const { plan, rehearsal } = clerk;
    clerk.hold("p", 6);
    clerk.passGate(0, 14);
    clerk.hold("q", 7);
    clerk.hold("r", 7);
    clerk.passGate(1, 25);
    clerk.go([plan.urn[0], plan.urn[1] + 0.85]);
    clerk.pressWhenOffered("Pour a cup", 60);
    for (const [i, [across, out]] of plan.clerks.entries()) {
      clerk.go([across - 1, out]);
      if (i < 2) {
        rehearsal.press("Hold it out");
        rehearsal.wait(3);
        rehearsal.press("Take it back");
      }
      rehearsal.press("Give");
      if (i < 2) clerk.pressWhenOffered("Take it from yourself", 14);
    }
    rehearsal.wait(3);
    clerk.passGate(2, 5);
    clerk.hold("c", 4);
    clerk.go([plan.gap[0] - 0.6, 0]);
    clerk.push(plan.gap[1] + 0.6, 30);
    expect(rehearsal.at[0]).toBeGreaterThan(plan.gap[1] + 0.3);
    for (const typist of TYPISTS) clerk.hold(typist, 7);
    rehearsal.wait(20);
    clerk.go(plan.visitor);
    clerk.pressWhenOffered("Take the Ticket", 20);
    clerk.go([plan.gap[1] + 0.5, 0]);
    rehearsal.walk(plan.gap[1] - 1, 0);
    for (let waited = 0; waited < 40 && rehearsal.wentTo === null; waited += 1) rehearsal.wait(1);
    expect(rehearsal.wentTo).toBe("last_train");
  });
});
