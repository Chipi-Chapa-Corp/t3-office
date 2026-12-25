import type { Deed } from "@t3-office/protocol";
import { describe, expect, it } from "vitest";
import { seeded } from "../../world/random.ts";
import { berthsOf, CARRIAGES, type Carriage, carryOver, couple, LENGTH, type Train, weatherIn } from "./carriages.ts";
import { BELONGINGS, DEEDS, find, FIRST_RIDE, isWithinReach, lift, PUT_BACK_AFTER, readJourney, readRide, type Ride, setDown, writeRide } from "./journey.ts";

const allTrains = (left: Train): Train[] => (left.length === 0 ? [[]] : left.flatMap((carriage) => allTrains(left.filter((other) => other !== carriage)).map((rest) => [carriage, ...rest])));
const TRAINS = allTrains(CARRIAGES);
const nameOf = (train: Train) => train.join(" ");
const nextTo = (train: Train): Train[] => train.flatMap((carriage) => train.map((_, place) => couple(train, carriage, place)));

function movesUntil(isGood: (train: Train) => boolean): Map<string, number> {
  const steps = new Map(TRAINS.filter(isGood).map((train) => [nameOf(train), 0]));
  const queue = TRAINS.filter(isGood);
  for (const train of queue) {
    for (const next of nextTo(train)) {
      if (steps.has(nameOf(next))) continue;
      steps.set(nameOf(next), steps.get(nameOf(train))! + 1);
      queue.push(next);
    }
  }
  return steps;
}

class Passenger {
  #deeds: Deed[] = [];
  clock = 100;

  constructor(public ride: Ride) {}

  get journey() {
    return readJourney(this.ride, this.#deeds, this.clock);
  }

  tell(what: string, who = "me"): void {
    this.clock += 1;
    this.#deeds.push({ who, what, at: this.clock * 1000 });
    const { wanted, found, hasShown, hasBraked } = this.journey;
    if (!wanted) return;
    this.ride = readRide(writeRide({ train: wanted, found, hasShown, hasBraked }));
    this.#deeds = [];
  }

  move(carriage: Carriage, place: number): void {
    this.tell(lift(carriage));
    this.tell(setDown(place));
  }
}

function solve(passenger: Passenger): void {
  passenger.tell(DEEDS.show);
  for (const thing of BELONGINGS) {
    const steps = movesTo[thing];
    while (steps.get(nameOf(passenger.ride.train))! > 0) {
      const { train } = passenger.ride;
      const [carriage, place] = train.flatMap((one) => train.map((_, at) => [one, at] as const)).find(([one, at]) => steps.get(nameOf(couple(train, one, at)))! < steps.get(nameOf(train))!)!;
      passenger.move(carriage, place);
    }
    passenger.tell(find(thing));
  }
  passenger.tell(DEEDS.brake);
  passenger.tell(DEEDS.liftEngine);
}

const movesTo = Object.fromEntries(BELONGINGS.map((thing) => [thing, movesUntil((train) => isWithinReach(thing, train))])) as Record<(typeof BELONGINGS)[number], Map<string, number>>;

describe("the last train", () => {
  it("gives nothing away at the platform, but one move of a carriage is always enough for each thing", () => {
    for (const thing of BELONGINGS) {
      expect(isWithinReach(thing, FIRST_RIDE.train)).toBe(false);
      expect(movesTo[thing].size).toBe(TRAINS.length);
      expect(Math.max(...movesTo[thing].values())).toBe(1);
    }
  });

  it("can be brought to a stop from every order of its carriages", () => {
    for (const train of TRAINS.filter((_, i) => i % 37 === 0)) {
      const passenger = new Passenger({ ...FIRST_RIDE, train });
      solve(passenger);
      expect(passenger.journey.arrivedSince).not.toBeNull();
    }
  });

  it("can still be stopped after any nonsense two people did on it", () => {
    for (let seed = 1; seed <= 60; seed += 1) {
      const random = seeded(seed * 101);
      const passenger = new Passenger(FIRST_RIDE);
      const deeds = [...CARRIAGES.map(lift), ...CARRIAGES.map((_, i) => setDown(i)), ...BELONGINGS.map(find), DEEDS.show, DEEDS.brake, "nonsense"];
      for (let i = 0; i < 120; i += 1) passenger.tell(deeds[Math.floor(random() * deeds.length)]!, random() < 0.5 ? "me" : "you");
      expect(passenger.ride.train.toSorted()).toEqual([...CARRIAGES].toSorted());
      passenger.clock += PUT_BACK_AFTER;
      solve(passenger);
      expect(passenger.journey.arrivedSince).not.toBeNull();
    }
  });

  it("gives up nothing before its time", () => {
    const passenger = new Passenger(FIRST_RIDE);
    for (const thing of BELONGINGS) passenger.tell(find(thing));
    passenger.tell(DEEDS.brake);
    passenger.tell(DEEDS.liftEngine);
    expect(passenger.journey).toMatchObject({ found: [], hasBraked: false, arrivedSince: null });
  });

  it("lets a carriage slip back when nobody sets it down", () => {
    const passenger = new Passenger(FIRST_RIDE);
    passenger.tell(lift("rain"));
    expect(passenger.journey.lifted?.carriage).toBe("rain");
    passenger.tell(setDown(0), "you");
    expect(passenger.ride.train).toEqual(FIRST_RIDE.train);
    passenger.clock += PUT_BACK_AFTER;
    expect(passenger.journey.lifted).toBeNull();
  });

  it("carries everybody along with the carriage they stand in", () => {
    for (const train of TRAINS.filter((_, i) => i % 97 === 0)) {
      const [before, after] = [berthsOf(FIRST_RIDE.train), berthsOf(train)];
      for (const berth of before) {
        for (const across of [berth.from + 0.5, (berth.from + berth.to) / 2, berth.to - 0.5]) {
          const now = across + carryOver(before, after, across);
          const { from, to } = after.find(({ carriage }) => carriage === berth.carriage)!;
          expect(now).toBeGreaterThanOrEqual(from - 1e-9);
          expect(now).toBeLessThanOrEqual(to + 1e-9);
        }
      }
    }
  });

  it("is longer inside wherever the long carriage blows", () => {
    for (const { carriage, from, to } of berthsOf(FIRST_RIDE.train)) expect(to - from).toBeCloseTo(weatherIn(FIRST_RIDE.train, carriage).isEndless ? LENGTH.endless : LENGTH.usual);
  });
});
