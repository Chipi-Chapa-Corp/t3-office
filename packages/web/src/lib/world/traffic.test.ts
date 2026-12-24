import { describe, expect, it } from "vitest";
import { planCity, type CityFrame } from "./cityPlan.ts";
import { UNPAINTED } from "./plan.ts";
import { drive } from "../driving.ts";
import { isGreen, Traffic } from "./traffic.ts";
import { TRAM, TRAM_TAIL } from "./vehicles/catalog.ts";
import { LIGHTS } from "./vehicles/fleet.ts";

const FRAME: CityFrame = {
  centerX: 20,
  centerZ: 14,
  halfW: 24,
  halfD: 18,
  skatepark: { x0: -50.5, x1: -23.3, z0: 2, z1: 26 },
  walkable: { x0: -55.7, x1: 70.5, z0: -30.5, z1: 58.5 },
  hallZ: 14,
};
const STEP = 1 / 30;

describe("city traffic", () => {
  it("never drives one car into another, even while cabs come and go", () => {
    const plan = planCity(FRAME, UNPAINTED);
    const traffic = new Traffic(plan);
    const cab = { x: plan.pickupRoad.laneX, z: FRAME.hallZ, yaw: Math.PI, halfLength: 2 };
    for (let frame = 0; frame < 120 / STEP; frame += 1) {
      const isCabHere = Math.floor((frame * STEP) / 10) % 2 === 1;
      traffic.step(STEP, 0, 0, isCabHere ? [cab] : []);
      if (frame % 15 !== 0) continue;
      for (const [i, a] of traffic.cars.entries()) {
        for (const b of traffic.cars.slice(i + 1)) {
          if (a.yaw !== b.yaw) continue;
          const isSameLane = Math.abs(Math.sin(a.yaw)) > 0.5 ? a.z === b.z : a.x === b.x;
          if (!isSameLane) continue;
          expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan(a.halfLength + b.halfLength);
        }
      }
    }
  });

  it("brakes for a person on the road and lets the queue behind stop too", () => {
    const plan = planCity(FRAME, UNPAINTED);
    const traffic = new Traffic(plan);
    const lane = plan.lanes[0]!;
    const person = { x: lane.fixed, z: FRAME.hallZ, yaw: 0, halfLength: 0.3 };
    for (let frame = 0; frame < 60 / STEP; frame += 1) traffic.step(STEP, 0, 0, [person]);
    const stopped = traffic.cars.filter((car) => car.x === lane.fixed && car.z < person.z && car.z > person.z - 60);
    expect(stopped.length).toBeGreaterThan(1);
    for (const car of stopped) expect(person.z - car.z).toBeGreaterThan(car.halfLength + person.halfLength);
  });

  it("turns the wheels exactly as far as the car has rolled and lights the brake lamps when it slows down", () => {
    const plan = planCity(FRAME, UNPAINTED);
    const traffic = new Traffic(plan);
    const cars = traffic.rides.filter(({ asset }) => asset !== TRAM && asset !== TRAM_TAIL);
    let braked = 0;
    traffic.step(STEP, 0, 0, []);
    for (let frame = 0; frame < 40 / STEP; frame += 1) {
      const before = traffic.rides.map((ride) => ({ ...ride }));
      const speeds = traffic.cars.map(({ speed }) => speed);
      traffic.step(STEP, 0, 0, []);
      traffic.rides.forEach((ride, i) => {
        const last = before[i]!;
        const moved = (ride.x - last.x) * Math.sin(ride.yaw) + (ride.z - last.z) * Math.cos(ride.yaw);
        if (Math.abs(moved) < 5) expect(ride.travelled - last.travelled).toBeCloseTo(moved, 6);
      });
      traffic.cars.forEach((car, i) => {
        if (speeds[i]! - car.speed < 2 * STEP) return;
        const ride = cars.find(({ x, z }) => x === car.x && z === car.z);
        if (!ride) return;
        braked += 1;
        expect(ride.lights & LIGHTS.brake).toBe(LIGHTS.brake);
      });
    }
    expect(braked).toBeGreaterThan(20);
  });

  it("never gives both streets of a crossing a green light", () => {
    for (let time = 0; time < 60; time += 0.1) expect(isGreen("x", time) && isGreen("z", time)).toBe(false);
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
    const plan = planCity(FRAME, UNPAINTED);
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
