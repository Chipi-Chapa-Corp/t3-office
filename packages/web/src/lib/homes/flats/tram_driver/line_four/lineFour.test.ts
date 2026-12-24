import { gzipSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { bakeVenue } from "../../../../../../bake/bakeVenue.ts";
import { Rehearsal } from "../../../../elsewhere/testing/rehearse.ts";
import type { VenuePack } from "../../../../venues/venue.ts";
import { openParcel } from "../../../../world/parcel.ts";
import { NOTCHES, PACE_A_NOTCH, readOrder, rideAt, standsAt } from "./driving.ts";
import { TRAIN_FAR_BELOW } from "./farBelow.ts";
import { MODELS } from "./models.ts";
import place from "./place.ts";
import { ROLL_HANDLE, STOOL } from "./sizes.ts";
import { type Belonging, type Passenger, PASSENGER_NAMES, PASSENGERS, Story } from "./story.ts";
import { lengthOf, type Stop, STOPS } from "./track.ts";

const PACK = bakeVenue(MODELS);
const MOST = { zipped: 400 * 1024, corners: 48_000 } as const;
const { solids } = openParcel<VenuePack>(PACK.slice(0));
const BRAKES_FOR = (NOTCHES * PACE_A_NOTCH) ** 2 / 3.8;
const LONGEST = lengthOf("branch") / 5;
const SPOTS: Readonly<Record<Belonging, readonly [number, number]>> = { crown: [2.3, 4], needle: [3.4, 4.2], key: [-1.4, 5.4] };
const WAITING: Readonly<Record<Passenger, readonly [number, number]>> = { pawn: [1.2, 3], thimble: [1.7, 2.9], mouse: [-0.4, 2.9] };
const RIDING: Readonly<Record<Passenger, readonly [number, number]>> = { pawn: [0.9, 0.2], thimble: [-0.4, 0.2], mouse: [-1.6, 0.2] };

class Driver {
  readonly tram = new Rehearsal(place, "party", "", solids);

  get ride() {
    return rideAt(readOrder(this.tram.notes.get("order") ?? null, "depot"), this.tram.clock);
  }

  get story(): Story {
    return new Story(this.tram.log);
  }

  driveTo(stop: Stop): void {
    const { tram } = this;
    tram.sit("tram_stool-0-0");
    for (let notch = 0; notch < NOTCHES; notch += 1) tram.tap("KeyW");
    tram.wait(1);
    for (let waited = 0; waited < LONGEST; waited += 0.1) {
      const { track, along } = this.ride;
      const left = STOPS[stop].at - along;
      if ((stop !== "someone" || track === "branch") && left > 0 && left < BRAKES_FOR) break;
      tram.wait(0.1);
    }
    tram.tap("KeyS");
    tram.wait(8);
    tram.sit(null);
    expect(standsAt(this.ride)).toBe(stop);
  }

  errands(stop: Stop): void {
    const { tram } = this;
    const go = (to: readonly [number, number]) => {
      if (to[1] > 1.2 && tram.at[2] < 1.2) tram.walk(0, 0.4);
      if (to[1] > 1.2 && tram.at[2] < 1.2) tram.walk(0, 2);
      if (to[1] < 1.2 && tram.at[2] > 1.2) tram.walk(0, 2);
      if (to[1] < 1.2 && tram.at[2] > 1.2) tram.walk(0, 0.4);
      expect(tram.walk(...to)).toBe(true);
    };
    for (const passenger of PASSENGER_NAMES) {
      const { lost, lies } = PASSENGERS[passenger];
      if (lies === stop && !this.story.is(`found ${lost}`)) {
        go(SPOTS[lost]);
        tram.press(`Pick up the ${lost}`);
      }
    }
    for (const [passenger, name] of [["pawn", "the pawn"], ["thimble", "the seamstress"], ["mouse", "the tin mouse"]] as const) {
      const { lost, waits } = PASSENGERS[passenger];
      const where = this.story.whereIs(passenger);
      if (!this.story.is(`found ${lost}`) || this.story.is(`gave ${lost}`) || (where === "waiting" && waits !== stop)) continue;
      go(where === "aboard" ? RIDING[passenger] : WAITING[passenger]);
      tram.press(`Give ${name} the ${lost}`);
    }
    tram.wait(6);
    go([1.2, 0.2]);
  }

  bringEverybodyHome(): void {
    this.errands("depot");
    for (let round = 0; round < 3 && !this.story.isSignalClear; round += 1) for (const stop of ["home", "sorry", "depot"] as const) {
      if (this.story.isSignalClear) break;
      this.driveTo(stop);
      this.errands(stop);
    }
  }
}

describe("line 4 inside the walls", () => {
  it("is solved on foot and from the stool: everybody home, then the last stop answers", () => {
    const driver = new Driver();
    driver.bringEverybodyHome();
    expect(driver.story.isSignalClear).toBe(true);
    driver.driveTo("someone");
    for (let ring = 0; ring < 3; ring += 1) {
      expect(driver.story.is("answered")).toBe(false);
      driver.tram.sit("tram_stool-0-0");
      driver.tram.tap("KeyF");
      driver.tram.sit(null);
      driver.tram.wait(1.5);
    }
    expect(driver.story.is("answered")).toBe(true);
    expect(driver.tram.sung.get("someone")).toBeGreaterThan(0);
    driver.tram.walk(0, 0.4);
    driver.tram.walk(0, 2);
    expect(driver.tram.walk(3.4, 5.4)).toBe(true);
    driver.tram.wait(5);
    expect(driver.tram.played).not.toContain(TRAIN_FAR_BELOW);
    driver.tram.wait(4);
    expect(driver.tram.played).toContain(TRAIN_FAR_BELOW);
    driver.tram.sit("bench_place-0-0");
    expect(driver.story.is("together")).toBe(true);
  });

  it("keeps to the loop while a lamp of the signal is red", () => {
    const driver = new Driver();
    driver.driveTo("sorry");
    driver.driveTo("depot");
    expect(driver.ride.track).toBe("loop");
  });

  it("opens its door only at a stop and takes back in whoever is left on the platform", () => {
    const driver = new Driver();
    expect(driver.tram.walk(0, 3)).toBe(true);
    driver.tram.sit("tram_stool-0-0");
    driver.tram.tap("KeyW");
    driver.tram.sit(null);
    driver.tram.wait(1);
    expect(driver.tram.at[2]).toBeLessThan(1.2);
    expect(driver.tram.walk(0, 3)).toBe(false);
    expect(driver.tram.at[2]).toBeLessThan(1.3);
  });

  it("weighs no more than a venue may", () => {
    expect(gzipSync(new Uint8Array(PACK)).length).toBeLessThan(MOST.zipped);
    expect(Object.values(MODELS).reduce((sum, carve) => sum + carve().build().position.length / 4, 0)).toBeLessThan(MOST.corners);
  });

  it("moves only what is near past the tram, not the whole house", () => {
    const { tram } = new Driver();
    expect([...tram.shown.values()].filter(Boolean).length).toBeLessThan(tram.shown.size / 2.5);
  });

  it("lets a passenger board the first time the tram stands beside them", () => {
    const driver = new Driver();
    driver.tram.wait(3);
    expect(driver.story.whereIs("thimble")).toBe("aboard");
    expect(Math.hypot(driver.tram.at[0] - STOOL[0], driver.tram.at[2] - ROLL_HANDLE[2])).toBeLessThan(3);
  });
});
