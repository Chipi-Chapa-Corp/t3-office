import { describe, expect, it } from "vitest";
import { changeOrder, NOTCHES, type Order, PACE_A_NOTCH, readOrder, rideAt, standsAt, writeOrder } from "./driving.ts";
import { type Fact, isCalling, PASSENGER_NAMES, PASSENGERS, Story } from "./story.ts";
import { lengthOf, POINTS, spotOn, type Stop, STOP_NAMES, STOPS, TRACKS } from "./track.ts";

const DT = 1 / 30;
const LONGEST = lengthOf("branch") / PACE_A_NOTCH;

class Driver {
  clock = 100;
  order: Order = readOrder(null, "depot");

  get ride() {
    return rideAt(this.order, this.clock);
  }

  change(change: Parameters<typeof changeOrder>[2]): void {
    this.order = readOrder({ work: writeOrder(changeOrder(this.order, this.clock, change)), at: this.clock * 1000 }, "depot");
  }

  wait(seconds: number, until: () => boolean = () => false): void {
    for (let left = seconds; left > 0 && !until(); left -= DT) this.clock += DT;
  }

  driveTo(stop: Stop, notch: number, aims = 0): void {
    this.change({ notch, next: STOPS[stop].track });
    const brakesFor = (notch * PACE_A_NOTCH) ** 2 / 3.8;
    this.wait(LONGEST, () => {
      const { track, along } = this.ride;
      return track === STOPS[stop].track && along > STOPS[stop].at - brakesFor + aims && along < STOPS[stop].at;
    });
    this.change({ notch: 0 });
    this.wait(20);
  }
}

describe("the line inside the walls", () => {
  it("has one unbroken pair of rails to every stop", () => {
    for (const track of TRACKS) {
      for (let along = 0; along < lengthOf(track); along += 0.25) {
        const [here, there] = [spotOn(track, along), spotOn(track, along + 0.25)];
        expect(Math.hypot(there.x - here.x, there.z - here.z)).toBeLessThan(0.26);
        expect(Math.cos(there.turn - here.turn)).toBeGreaterThan(0.999);
      }
    }
  });

  it("parts only at the points and comes together again", () => {
    for (let along = 0; along < POINTS; along += 1) {
      const [loop, branch] = [spotOn("loop", along), spotOn("branch", along)];
      expect(Math.hypot(loop.x - branch.x, loop.z - branch.z)).toBeLessThan(1e-6);
    }
    const [loop, branch] = TRACKS.map((track) => spotOn(track, POINTS + 10));
    expect(Math.hypot(loop!.x - branch!.x, loop!.z - branch!.z)).toBeGreaterThan(2);
  });
});

describe("driving", () => {
  it("never jumps, whatever the driver does, and never runs backwards", () => {
    const driver = new Driver();
    for (let i = 0; i < 400; i += 1) {
      const before = driver.ride;
      if (i % 7 === 0) driver.change({ notch: (i * 5) % (NOTCHES + 1) });
      if (i % 11 === 0) driver.change({ next: i % 22 ? "loop" : "branch" });
      expect(Math.abs(driver.ride.along - before.along)).toBeLessThan(2e-3);
      const at = spotOn(driver.ride.track, driver.ride.along);
      driver.wait(0.4);
      const then = spotOn(driver.ride.track, driver.ride.along);
      expect(Math.hypot(then.x - at.x, then.z - at.z)).toBeLessThan(NOTCHES * PACE_A_NOTCH * 0.4 + 0.3);
    }
  });

  it("stands exactly at the pole after a brake within three metres of the right moment", () => {
    for (const stop of STOP_NAMES) for (const notch of [1, 2, 3, 4]) for (const aims of [-3, 0, 3].filter((off) => off < (notch * PACE_A_NOTCH) ** 2 / 3.8 - 0.4)) {
      const driver = new Driver();
      driver.driveTo(stop, notch, aims);
      expect(standsAt(driver.ride)).toBe(stop);
    }
  });

  it("runs past a stop when the driver brakes far too late", () => {
    const driver = new Driver();
    driver.driveTo("home", 4, 9);
    expect(standsAt(driver.ride)).toBeNull();
    expect(driver.ride.pace).toBe(0);
  });
});

describe("the passengers", () => {
  const solve = (stops: readonly Stop[]) => {
    const told: { what: string; at: number }[] = [];
    const tell = (fact: Fact) => told.push({ what: fact, at: 0 });
    for (const stop of stops) {
      for (const passenger of PASSENGER_NAMES) {
        const { lost, lies, waits } = PASSENGERS[passenger];
        if (lies === stop) tell(`found ${lost}`);
        const story = new Story(told);
        const isBeside = story.whereIs(passenger) === "aboard" || waits === stop;
        if (story.is(`found ${lost}`) && isBeside) tell(`gave ${lost}`);
      }
      new Story(told).follow(stop).forEach(tell);
    }
    return new Story(told);
  };

  it("all come home in three rounds of the loop, wherever one begins", () => {
    const rounds = Array.from({ length: 9 }, (_, i) => (["depot", "home", "sorry"] as const)[i % 3]!);
    for (const skipped of [0, 1, 2]) expect(solve([...rounds.slice(skipped), ...rounds.slice(0, skipped)]).isSignalClear).toBe(true);
  });

  it("never get stuck: from any beginning the same three rounds still bring everybody home", () => {
    const loops = ["depot", "home", "sorry", "depot", "home", "sorry", "depot", "home", "sorry"] as const;
    for (let seed = 0; seed < 200; seed += 1) {
      const wander = Array.from({ length: seed % 9 }, (_, i) => STOP_NAMES[(seed * 7 + i * (seed % 5) + i) % STOP_NAMES.length]!);
      expect(solve([...wander, ...loops]).isSignalClear).toBe(true);
    }
  });

  it("does not let the mouse walk before she is wound up", () => {
    expect(new Story([]).follow("sorry")).toEqual([]);
    expect(new Story([{ what: "gave key", at: 0 }]).follow("sorry")).toEqual(["boarded mouse"]);
  });

  it("answers three rings in a row, not three rings in a day", () => {
    expect(isCalling([10, 12, 14], 15)).toBe(true);
    expect(isCalling([10, 40, 80], 81)).toBe(false);
  });
});
