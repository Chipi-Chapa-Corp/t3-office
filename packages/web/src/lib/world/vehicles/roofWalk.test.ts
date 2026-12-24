import { beforeAll, describe, expect, it } from "vitest";
import { joinKits, packModel } from "../kitFormat.ts";
import { Kit } from "../kitMesh.ts";
import { Roofs, type Vehicle } from "./roofWalk.ts";
import { type Car, FRAME, Jumper, parkCar, rollOn } from "../testing/jumper.ts";
import type { Spot } from "../townPlan.ts";
import { CARS, GLAZING, HIRED, sizeOf } from "./catalog.ts";
import { Deck } from "./deck.ts";
import { WORKSHOPS } from "../workshop.ts";

const RUN = 4;
const STANDS_BACK = 1.1;
const SLIPS_AT_MOST = 3;
const VANS = ["car_camper", "car_baker", "robot_bus"];
const OPEN_TOPS = Object.keys(HIRED);
const KINDS = [...CARS, ...Object.keys(HIRED)];
const AROUND = Array.from({ length: 8 }, (_, i) => (i * Math.PI) / 4);

let kit: Kit;
beforeAll(() => {
  kit = new Kit(joinKits(WORKSHOPS.fleet().map(([name, model]) => packModel(name, model))));
}, 60_000);

function roofsOf(...cars: readonly Vehicle[]): Roofs {
  const roofs = new Roofs(cars);
  roofs.attach(kit);
  return roofs;
}

function spotBy({ x, z, yaw }: Vehicle, ahead: number, side: number): Spot {
  const [sin, cos] = [Math.sin(yaw), Math.cos(yaw)];
  return [x + sin * ahead + cos * side, z + cos * ahead - sin * side];
}

function jumpAt(roofs: Roofs, car: Car, from: Spot, aim: Spot) {
  const person = new Jumper(roofs, [car], spotBy(car, ...from));
  person.velocity = [Math.sin(car.yaw) * car.speed, Math.cos(car.yaw) * car.speed];
  let [sunk, highest] = [0, 0];
  for (let frame = 0; frame < 1.4 / FRAME; frame += 1) {
    const [aimX, aimZ] = spotBy(car, ...aim);
    const [dx, dz] = [aimX - person.at[0], aimZ - person.at[1]];
    const away = Math.hypot(dx, dz);
    const pace = away > 0.15 ? RUN / away : 0;
    const ownPace = person.walk.vehicle ? 0 : car.speed;
    if (frame === 6) person.jump();
    person.step([dx * pace + Math.sin(car.yaw) * ownPace, dz * pace + Math.cos(car.yaw) * ownPace]);
    if (person.feet > 0.05) sunk = Math.max(sunk, (roofs.under(person.at, Infinity, car)?.height ?? 0) - person.feet);
    if (person.isGrounded) highest = Math.max(highest, person.feet);
  }
  return { person, sunk, highest };
}

describe("standing on vehicles", { timeout: 60_000 }, () => {
  it.each(KINDS)("puts the feet on the metal of %s, on bonnet, slopes and roof", (asset) => {
    const parts = [asset, asset + GLAZING].filter((name) => kit.idOf(name) !== undefined).map((name) => kit.trianglesOf(name));
    const deck = new Deck(parts);
    const { length, halfWidth } = sizeOf(asset);
    const spots = Array.from({ length: 60 }, (_, i): Spot => [(((i * 0.618) % 1) - 0.5) * (length - 0.5), (((i * 0.414) % 1) - 0.5) * (halfWidth * 2 - 0.5)]);
    const gaps = topsOf(parts, spots).map((top, i) => deck.heightAt(...spots[i]!) - top).sort((a, b) => a - b);
    expect(gaps[3]).toBeGreaterThan(-0.02);
    if (!OPEN_TOPS.includes(asset)) expect(gaps[50]).toBeLessThan(0.03);
  });

  it.each(KINDS)("lets a person jump at %s from every side, never inside it and never thrown off it", (asset) => {
    const { length, halfWidth } = sizeOf(asset);
    const [bonnet, car] = [length * 0.34, parkCar(asset)];
    const roofs = roofsOf(car);
    for (const speed of [0, 1.5]) {
      car.speed = speed;
      const heights = AROUND.map((from) => {
        const [ahead, side] = [Math.cos(from), Math.sin(from)];
        const edge = Math.min(halfWidth / Math.max(1e-6, Math.abs(side)), (length / 2 - bonnet) / Math.max(1e-6, Math.abs(ahead)));
        const isBehind = ahead < -0.1;
        const start: Spot = isBehind ? [ahead * (length / 2 + STANDS_BACK), side * (halfWidth + STANDS_BACK)] : [bonnet + ahead * (edge + STANDS_BACK), side * (edge + STANDS_BACK)];
        const { person, sunk, highest } = jumpAt(roofs, car, start, isBehind ? [0, 0] : [bonnet, 0]);
        expect(sunk, `from ${from} at ${speed} m/s`).toBeLessThan(0.36);
        expect(person.furthestPush, `from ${from} at ${speed} m/s`).toBeLessThan((RUN + speed + SLIPS_AT_MOST * 2) * FRAME);
        return isBehind ? null : highest;
      });
      const onBonnet = heights.filter((height) => height !== null);
      const seen = `${speed} m/s: ${onBonnet.map((height) => height.toFixed(2)).join(" ")}`;
      if (VANS.includes(asset)) expect(Math.max(...onBonnet), seen).toBeLessThan(1.3);
      else expect(Math.min(...onBonnet), seen).toBeGreaterThan(0.45);
    }
  });

  it("reaches the roof of a van from the roof of the car in front of it", () => {
    const [van, car] = [parkCar("car_camper", { x: 0, z: 0, yaw: 0 }), parkCar("car_wagon", { id: "trip-front", x: 0, z: 5.1, yaw: 0 })];
    const person = new Jumper(roofsOf(van, car), [van, car], [0, 4.4], 3);
    for (let time = 0; time < 0.8; time += FRAME) person.step([0, 0]);
    expect(person.walk.vehicle).toBe(car);
    for (let time = 0; time < 1.4; time += FRAME) {
      if (person.at[1] < 3.5 && person.walk.vehicle === car && person.isGrounded) person.jump();
      person.step([0, person.at[1] > 0.4 ? -RUN * 1.3 : 0]);
    }
    expect(person.walk.vehicle).toBe(van);
    expect(person.feet).toBeGreaterThan(1.8);
  });

  it("goes along with the car round a bend and slides forward when it brakes hard", () => {
    const car = parkCar("car_wagon", { yaw: 0, x: 0, z: 0 });
    const roofs = roofsOf(car);
    const person = new Jumper(roofs, [car], [0.1, -0.6], 2);
    for (let time = 0; time < 0.8; time += FRAME) person.step([0, 0]);
    const start = person.walk.perch!;
    for (let time = 0; time < 6; time += FRAME) {
      person.step([0, 0], () => {
        car.speed = Math.min(5, car.speed + 2 * FRAME);
        if (time > 3) car.yaw += 0.6 * FRAME;
        rollOn(car);
      });
    }
    const carried = person.walk.perch!;
    expect(carried).toEqual({ vehicle: start.vehicle, ahead: expect.closeTo(start.ahead, 1), side: expect.closeTo(start.side, 1) });
    const [seenX, seenZ] = roofs.placeOf(carried, car);
    expect(Math.hypot(person.at[0] - seenX, person.at[1] - seenZ)).toBeLessThan(0.02);
    for (let time = 0; time < 1; time += FRAME) {
      person.step([0, 0], () => {
        car.speed = Math.max(0, car.speed - 11 * FRAME);
        rollOn(car);
      });
    }
    const { perch } = person.walk;
    expect(perch === null || perch.ahead > carried.ahead + 0.3).toBe(true);
  });
});

function topsOf(parts: readonly Float32Array[], spots: readonly Spot[]): number[] {
  const tops = spots.map(() => 0);
  for (const corners of parts) for (let i = 0; i < corners.length; i += 9) {
    const [ax, ay, az, bx, by, bz, cx, cy, cz] = corners.subarray(i, i + 9) as unknown as number[] as [number, number, number, number, number, number, number, number, number];
    const area = (bx - ax) * (cz - az) - (cx - ax) * (bz - az);
    spots.forEach(([ahead, side], k) => {
      const b = ((side - ax) * (cz - az) - (cx - ax) * (ahead - az)) / area;
      const c = ((bx - ax) * (ahead - az) - (side - ax) * (bz - az)) / area;
      if (b >= 0 && c >= 0 && b + c <= 1) tops[k] = Math.max(tops[k]!, ay + (by - ay) * b + (cy - ay) * c);
    });
  }
  return tops;
}
