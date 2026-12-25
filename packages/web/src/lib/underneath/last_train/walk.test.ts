import { describe, expect, it } from "vitest";
import { Rehearsal } from "../../elsewhere/testing/rehearse.ts";
import { carveRecipes } from "../../world/kitFormat.ts";
import { berthAt, type Berth, berthsOf, type Carriage, couple, type Train } from "./carriages.ts";
import { DOOR_AT, middleOf, PLATFORM, TERMINUS, toySpot } from "./dress.ts";
import { FIRST_RIDE, writeRide } from "./journey.ts";
import { MODELS } from "./models.ts";
import place from "./place.ts";
import { STATION } from "./sizes.ts";

const SOLIDS = Object.fromEntries(carveRecipes(MODELS).map(([name, { solids }]) => [name, solids!]));

class Traveller {
  readonly rehearsal = new Rehearsal(place, "party", writeRide(FIRST_RIDE), SOLIDS);
  train: Train = FIRST_RIDE.train;

  get berths(): Berth[] {
    return berthsOf(this.train);
  }

  berth(carriage: Carriage): Berth {
    return this.berths.find((berth) => berth.carriage === carriage)!;
  }

  walk(across: number, out = 0): void {
    const isThere = Array.from({ length: 6 }).some(() => this.rehearsal.walk(across, out));
    expect(isThere, `the way to ${across.toFixed(1)}, ${out} ends at ${this.rehearsal.at.map((part) => part.toFixed(2)).join(", ")}`).toBe(true);
  }

  board(): void {
    this.walk(DOOR_AT, PLATFORM.out + 1.6);
    this.walk(DOOR_AT, PLATFORM.out + STATION.edge + 0.5);
    this.rehearsal.press("Board the train");
    this.rehearsal.wait(0.1);
    expect(this.rehearsal.cat!.x).toBeGreaterThan(this.rehearsal.at[0]);
  }

  passTheConductor(): void {
    this.walk(this.berth("bench").to - 2);
    this.rehearsal.press("Show the Ticket");
    this.rehearsal.wait(6);
  }

  couple(carriage: Carriage, slot: number): void {
    const model = this.berth("model");
    this.walk(model.from + 1);
    this.walk(toySpot(this.berths, this.train.indexOf(carriage))[0], 0.05);
    this.rehearsal.press(carriage === "rain" ? "Lift the rain" : carriage === "kitchen" ? "Lift the kitchen" : "Lift the ceiling");
    this.walk(toySpot(this.berths, slot)[0], 0.05);
    this.rehearsal.press("Set it down here");
    this.train = couple(this.train, carriage, slot);
    this.rehearsal.wait(0.2);
    expect(berthAt(this.berths, this.rehearsal.at[0])!.carriage).toBe("model");
    this.walk(this.rehearsal.at[0]);
  }
}

describe("walking through the last train", () => {
  it("states how solid every model is, so that the pack is baked in a moment", () => {
    for (const [name, solids] of Object.entries(SOLIDS)) expect(solids, name).toBeDefined();
  });

  it("does not let anybody past the conductor without a Ticket, nor into the cab without the key", () => {
    const you = new Traveller();
    you.board();
    const bench = you.berth("bench");
    expect(you.rehearsal.walk(bench.to + 1, 0)).toBe(false);
    you.passTheConductor();
    you.walk(-0.7);
    expect(you.rehearsal.walk(1, 0)).toBe(false);
  });

  it("keeps the noon inside the field, and out of it when the kitchen blows sleep over the wheat", () => {
    const you = new Traveller();
    const isNoon = () => you.rehearsal.shown.get("noon_sky");
    you.board();
    you.passTheConductor();
    expect(isNoon()).toBe(false);
    you.walk(middleOf(you.berth("field")));
    expect(isNoon()).toBe(true);
    you.couple("kitchen", you.train.indexOf("field") - 1);
    you.walk(middleOf(you.berth("field")));
    expect(isNoon()).toBe(false);
  });

  it("is brought to its last stop on foot by one person", () => {
    const you = new Traveller();
    const { rehearsal } = you;
    you.board();
    you.passTheConductor();
    you.couple("rain", 4);
    you.walk(middleOf(you.berth("field")));
    rehearsal.press("Climb");
    for (let chase = 0; chase < 4; chase += 1) you.walk(-40 + chase * 12, rehearsal.at[2]);
    you.walk(-3.6, rehearsal.at[2]);
    rehearsal.wait(3);
    rehearsal.press("Take the cap");
    rehearsal.press("Climb down");
    you.couple("kitchen", 5);
    you.walk(you.berth("bench").to - 2);
    rehearsal.press("Borrow the key");
    you.couple("ceiling", you.train.indexOf("kitchen") - 1);
    you.walk(middleOf(you.berth("kitchen")) + 1);
    rehearsal.press("Take the coffee");
    you.walk(3);
    rehearsal.press("Pull the brake");
    you.walk(toySpot(you.berths, 0)[0], 0.05);
    rehearsal.press("Lift the engine off the rails");
    rehearsal.wait(9);
    expect(Math.abs(rehearsal.at[2] - TERMINUS.out)).toBeLessThan(6);
  });
});
