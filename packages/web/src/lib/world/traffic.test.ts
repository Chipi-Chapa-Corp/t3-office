import { type Collider, createCollider, distanceToCollider, WORLD_SCALE } from "@t3-office/protocol";
import { describe, expect, it } from "vitest";
import { drive } from "../driving.ts";
import { type CityFrame, planCity } from "./cityPlan.ts";
import { type Box, inBox, toWorldSpot, UNPAINTED } from "./plan.ts";
import { collideProps } from "./solids.ts";
import { lightFor } from "./streets/rules.ts";
import { spotOnLane } from "./streets/streets.ts";
import { PERIOD } from "./streets/timetable.ts";
import { planTraffic, rehearseTraffic } from "./streets/trafficPlan.ts";
import { gapBetween } from "./testing/outline.ts";
import { Traffic } from "./traffic.ts";
import { HIRED, TRAM } from "./vehicles/catalog.ts";
import { LIGHTS } from "./vehicles/fleet.ts";

const FRAME: CityFrame = {
  centerX: 20,
  centerZ: 14,
  halfW: 24,
  halfD: 18,
  skatepark: { x0: -50.5, x1: -23.3, z0: 2, z1: 26 },
  walkable: { x0: -55.7, x1: 70.5, z0: -30.5, z1: 58.5 },
  quarters: [],
  hallZ: 14,
};
const STEP = 1 / 30;
const NOON = 1_800_000_000;
const plan = planCity(FRAME, UNPAINTED);
const routes = planTraffic(plan.streets);
const log = rehearseTraffic(plan.streets);
const lane = plan.streets.lanes[0]!;
const LANE_X = spotOnLane(lane, 0, 0).x;
const kerbs = Object.values(plan.streets.bays).flatMap((bay) => bay.spots.map((along) => spotOnLane(plan.streets.lanes[bay.lane]!, along, 0)));
const isAtKerb = (x: number, z: number) => kerbs.some((kerb) => Math.hypot(kerb.x - x, kerb.z - z) < 11);
const NOTHING: readonly Collider[] = [];
const AWAY = { x: 0, z: 0 };
const person = (x: number, z: number) => ({ x, z, yaw: 0, speed: 0, halfLength: 0.3 });

function open(clock: number, people: readonly ReturnType<typeof person>[] = []): Traffic {
  const traffic = new Traffic(plan, routes, (_, deliver) => deliver(log));
  for (let i = 0; traffic.cars.length === 0; i += 1) traffic.step(clock, AWAY, { people, vehicles: [], things: NOTHING, parked: NOTHING });
  return traffic;
}

function run(traffic: Traffic, from: number, seconds: number, people: readonly ReturnType<typeof person>[], watch = (_time: number) => {}, parked: readonly Collider[] = NOTHING): number {
  for (let frame = 1; frame <= seconds / STEP; frame += 1) {
    traffic.step(from + frame * STEP, AWAY, { people, vehicles: [], things: NOTHING, parked });
    watch(from + frame * STEP);
  }
  return from + seconds;
}

function waitForGap(traffic: Traffic, x: number, z: number): number {
  let now = NOON;
  while (now < NOON + PERIOD && traffic.cars.some((car) => car.speed > 0 && Math.hypot(car.x - x, car.z - z) < 20)) now = run(traffic, now, 1, []);
  return now;
}

function expectSameStreets(one: Traffic, other: Traffic, within: number): void {
  expect(one.cars).toHaveLength(other.cars.length);
  one.cars.forEach((car, i) => expect(Math.hypot(car.x - other.cars[i]!.x, car.z - other.cars[i]!.z)).toBeLessThan(within));
}

describe("city traffic", { timeout: 60_000 }, () => {
  it("shows everybody the same cars, whenever they came in", () => {
    const early = open(NOON);
    const now = run(early, NOON, 70, []);
    expect(early.cars.length).toBeGreaterThan(14);
    expectSameStreets(early, open(now), 0.46);
  });

  it("brakes for a person on the road, lets the queue behind stop too and is back in step with everybody else afterwards", () => {
    const blocked = open(NOON);
    const someone = person(LANE_X, FRAME.hallZ);
    let closest = Infinity;
    const later = run(blocked, waitForGap(blocked, someone.x, someone.z), 80, [someone], () => {
      for (const car of blocked.cars) closest = Math.min(closest, gapBetween(car, { ...someone, halfWidth: 0.3 }));
      for (const [i, one] of blocked.cars.entries()) for (const other of blocked.cars.slice(i + 1)) if (Math.hypot(one.x - other.x, one.z - other.z) < 8) expect(gapBetween(one, other)).toBeGreaterThan(-0.05);
    });
    const waiting = blocked.cars.filter((car) => Math.abs(car.x - LANE_X) < 1 && car.z < someone.z && car.speed < 0.2);
    expect(waiting.length).toBeGreaterThan(1);
    expect(closest).toBeGreaterThan(0.2);
    const evening = run(blocked, later, 200, []);
    expectSameStreets(blocked, open(evening), 0.6);
  });

  it.each([
    ["a bicycle that lies across the lane", { aside: 0.5, z: FRAME.hallZ, yaw: Math.PI / 2, halfLength: 0.7, halfWidth: 0.2 }],
    ["a bicycle that lies along the lane", { aside: 0.5, z: FRAME.hallZ, yaw: 0, halfLength: 0.7, halfWidth: 0.2 }],
    ["a car left askew with two wheels on the pavement", { aside: 1.9, z: FRAME.hallZ + 14, yaw: 0.35, halfLength: 1.92, halfWidth: 0.8 }],
  ])("drives around %s without touching it or oncoming cars", (_, { aside, ...left }) => {
    const traffic = open(NOON);
    const obstacle = { x: LANE_X - aside, ...left };
    const parked = [createCollider(obstacle.x / WORLD_SCALE, obstacle.z / WORLD_SCALE, left.halfWidth / WORLD_SCALE, left.halfLength / WORLD_SCALE, 0.5, left.yaw)];
    const passed = new Set<unknown>();
    let [toObstacle, betweenCars] = [Infinity, Infinity];
    run(traffic, waitForGap(traffic, obstacle.x, obstacle.z), 150, [], () => {
      for (const [i, car] of traffic.cars.entries()) {
        if (Math.hypot(car.x - obstacle.x, car.z - obstacle.z) < 9) {
          toObstacle = Math.min(toObstacle, gapBetween(car, obstacle));
          for (const other of traffic.cars.slice(i + 1)) betweenCars = Math.min(betweenCars, gapBetween(car, other));
        }
        if (Math.abs(car.x - LANE_X) < 3 && Math.abs(car.z - obstacle.z) < 1 && Math.cos(car.yaw) > 0.7) passed.add(car);
      }
    }, parked);
    expect(toObstacle).toBeGreaterThan(0);
    expect(betweenCars).toBeGreaterThan(-0.05);
    expect(passed.size).toBeGreaterThan(3);
    expect(traffic.cars.length).toBeLessThan(32);
  });

  it("stops for somebody who waits at a crossing, but not for ever", () => {
    const traffic = open(NOON);
    const isOnStreet = (crossing: Box, z: number) => Math.abs(z - crossing.z) < crossing.halfW;
    const isWalkedNorth = (crossing: Box) => Math.abs(toWorldSpot(crossing, 1, 0).z - crossing.z) > 0.9;
    const isApproached = (crossing: Box) =>
      traffic.cars.some(({ x, z, yaw, speed }) => {
        const room = (crossing.x - x) * Math.sin(yaw);
        return isOnStreet(crossing, z) && speed > 6 && room > 14 && room < 20;
      });
    let now = NOON;
    let approached: Box | undefined;
    while (!approached && now < NOON + PERIOD) {
      now = run(traffic, now, STEP, []);
      approached = plan.streets.crossings.filter(isWalkedNorth).find(isApproached);
    }
    const crossing = approached!;
    const middle = crossing.x;
    const isBefore = (x: number) => Math.abs(x - middle) < 9;
    let [stopped, passed] = [0, 0];
    run(traffic, now, 60, [person(middle, crossing.z - crossing.halfW - 0.7)], () => {
      const near = traffic.cars.filter(({ x, z }) => isBefore(x) && isOnStreet(crossing, z));
      if (near.some(({ speed }) => speed < 0.1)) stopped += STEP;
      if (near.some(({ x, speed }) => Math.abs(x - middle) < 1 && speed > 3)) passed += 1;
    });
    expect(stopped).toBeGreaterThan(1);
    expect(stopped).toBeLessThan(12);
    expect(passed).toBeGreaterThan(0);
  });

  it("turns the wheels exactly as far as the car has rolled and lights the brake lamps when it slows down", () => {
    const traffic = open(NOON);
    let [rolled, braked] = [0, 0];
    let before = traffic.rides.map((ride) => ({ ...ride }));
    let speeds = new Map(traffic.cars.map((car) => [car, car.speed]));
    run(traffic, NOON, 40, [], () => {
      traffic.rides.forEach((ride, i) => {
        const last = before[i]!;
        if (ride.isAway || last.isAway || ride.yaw !== last.yaw) return;
        const moved = (ride.x - last.x) * Math.sin(ride.yaw) + (ride.z - last.z) * Math.cos(ride.yaw);
        rolled += 1;
        expect(ride.travelled - last.travelled).toBeCloseTo(moved, 5);
      });
      for (const car of traffic.cars) {
        if ((speeds.get(car) ?? 0) - car.speed < 2 * STEP) continue;
        const ride = traffic.rides.find(({ asset, x, z }) => asset !== TRAM && Math.hypot(x - car.x, z - car.z) < 1e-6);
        if (!ride) continue;
        braked += 1;
        expect(ride.lights & LIGHTS.brake).toBe(LIGHTS.brake);
      }
      before = traffic.rides.map((ride) => ({ ...ride }));
      speeds = new Map(traffic.cars.map((car) => [car, car.speed]));
    });
    expect(rolled).toBeGreaterThan(5000);
    expect(braked).toBeGreaterThan(20);
  });

  it("signals before it turns and steers to the side it signals", () => {
    const traffic = open(NOON);
    const signalled = new Map<number, { side: number; at: number }>();
    const last = traffic.rides.map(({ yaw }) => yaw);
    let turns = 0;
    run(traffic, NOON, 120, [], (time) => {
      traffic.rides.forEach(({ asset, isAway, lights, yaw, steer, x, z }, i) => {
        const turned = Math.atan2(Math.sin(yaw - last[i]!), Math.cos(yaw - last[i]!));
        last[i] = yaw;
        if (isAway || asset === TRAM || Math.abs(turned) > 0.5 || isAtKerb(x, z)) return;
        const side = lights & LIGHTS.left ? 1 : lights & LIGHTS.right ? -1 : 0;
        if (side !== 0) signalled.set(i, { side, at: time });
        if (Math.abs(steer) < 0.25 || Math.abs(turned) < 0.01) return;
        turns += 1;
        expect(Math.sign(steer)).toBe(Math.sign(turned));
        const signal = signalled.get(i)!;
        expect(time - signal.at).toBeLessThan(1);
        expect(signal.side, asset).toBe(Math.sign(turned));
      });
    });
    expect(turns).toBeGreaterThan(100);
  });

  it("opens the tram doors only at a stop, only towards the pavement, and rings before it leaves", () => {
    const traffic = open(NOON);
    let [opened, rang] = [false, 0];
    let before = traffic.rides.map(({ x, z }) => ({ x, z }));
    run(traffic, NOON, 100, [], () => {
      rang += traffic.takeBells().length;
      traffic.rides.forEach(({ doors, x, z, yaw, isAway }, i) => {
        if (isAway || Math.abs(doors) < 0.05) return;
        opened ||= Math.abs(doors) > 0.95;
        const pavement = [x - Math.sign(doors) * Math.cos(yaw) * 2.4, z + Math.sign(doors) * Math.sin(yaw) * 2.4] as const;
        expect(plan.streets.roads.every((road) => !inBox(road, ...pavement))).toBe(true);
        expect(Math.hypot(x - before[i]!.x, z - before[i]!.z)).toBeLessThan(0.01);
      });
      before = traffic.rides.map(({ x, z }) => ({ x, z }));
    });
    expect(opened).toBe(true);
    expect(rang).toBeGreaterThan(1);
  });

  it("puts the robot cabs that were called on the road as solid as other cars, and takes them off again", () => {
    const traffic = open(NOON);
    const cab = { model: "robot_cab", x: 3, z: 5, yaw: Math.PI, halfLength: 1.99, halfWidth: 1, speed: 0, braking: 0, pitch: 0, steer: 0, travelled: 0, signal: null } as const;
    const solid = () => traffic.obstaclesFor([3, 12], 0, null, 30);
    const spots = () => solid().filter(({ asset }) => asset in HIRED).map(({ asset, x, z }) => ({ asset, x, z }));
    traffic.hire([cab, { ...cab, model: "robot_bus", z: 20 }, { ...cab, z: 12 }]);
    expect(spots()).toEqual([{ asset: "robot_cab", x: 3, z: 5 }, { asset: "robot_cab", x: 3, z: 12 }, { asset: "robot_bus", x: 3, z: 20 }]);
    expect(collideProps(solid()).some((shape) => distanceToCollider(shape, 3 / WORLD_SCALE, 20 / WORLD_SCALE) < 0)).toBe(true);
    traffic.hire([cab]);
    expect(spots()).toEqual([{ asset: "robot_cab", x: 3, z: 5 }]);
  });

  it("never gives both streets of a crossing a green light", () => {
    for (let time = 0; time < 60; time += 0.1) expect(lightFor("x", time) === "stop" || lightFor("z", time) === "stop").toBe(true);
  });

  it("stops within the room it has", () => {
    const driver = { speed: 7, cruise: 7, alarm: 0 };
    let room = 20;
    for (let i = 0; i < 600; i += 1) {
      drive(driver, [{ room, speed: 0 }], STEP);
      room -= driver.speed * STEP;
    }
    expect(room).toBeGreaterThan(0.2);
    expect(driver.speed).toBeLessThan(0.3);
  });
});

describe("the edge of the city", () => {
  it("closes every street a walker could leave through, leaving no gap a body fits into", () => {
    const bodyWidth = 0.72;
    for (const gate of plan.gates) {
      const across = (p: { readonly x: number; readonly z: number }) => (gate.axis === "x" ? p.z : p.x);
      const along = (p: { readonly x: number; readonly z: number }) => (gate.axis === "x" ? p.x : p.z);
      const row = [...gate.bollards, ...plan.placements.filter((p) => p.asset === "bollard" && along(p) === gate.at)]
        .map(across)
        .filter((at) => at > gate.from - 2 && at < gate.to + 2)
        .sort((a, b) => a - b);
      expect(row[0]).toBeLessThan(gate.from);
      expect(row.at(-1)).toBeGreaterThan(gate.to);
      for (let i = 1; i < row.length; i += 1) expect(row[i]! - row[i - 1]! - 0.24).toBeLessThan(bodyWidth);
    }
    expect(plan.gates).toHaveLength(6);
  });
});
