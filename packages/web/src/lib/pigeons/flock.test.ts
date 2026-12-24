import { createCollider, distanceToCollider, WORLD_SCALE } from "@t3-office/protocol";
import * as THREE from "three";
import { expect, it } from "vitest";
import { Flock } from "./flock.ts";

const DT = 1 / 30;
const HOME = { at: new THREE.Vector3(20, 0, 20), nearest: 3.4, furthest: 7.5 };
const fountain = createCollider(20 / WORLD_SCALE, 20 / WORLD_SCALE, 2.6 / WORLD_SCALE, 2.6 / WORLD_SCALE, 1.7);
const world = { colliders: [fountain], groundAt: () => 0 };
const silent = { flutter: () => undefined, peck: () => undefined };

function live(flock: Flock, seconds: number, people: (time: number) => readonly THREE.Vector3[] = () => [], each = () => undefined as void): void {
  for (let time = 0; time < seconds; time += DT) {
    flock.update(DT, people(time), world);
    each();
  }
}

it("left alone, pigeons stroll around their fountain and never into it", () => {
  const flock = new Flock(16, HOME, world, silent);
  const from = flock.pigeons.map(({ at }) => at.clone());
  live(flock, 40, undefined, () => {
    for (const { at, mood } of flock.pigeons) if (mood.type !== "fly") expect(distanceToCollider(fountain, at.x / WORLD_SCALE, at.z / WORLD_SCALE)).toBeGreaterThan(0);
  });
  expect(flock.pigeons.filter(({ at }, i) => at.distanceTo(from[i]!) > 0.3).length).toBeGreaterThan(8);
  for (const { at } of flock.pigeons) expect(at.distanceTo(HOME.at)).toBeLessThan(HOME.furthest + 1);
});

it("crumbs tossed at a bench never keep the pigeons waiting there for ever, however near home it is", () => {
  const bench = createCollider(20 / WORLD_SCALE, 29.5 / WORLD_SCALE, 1 / WORLD_SCALE, 0.3 / WORLD_SCALE, 0.9);
  const square = { ...world, colliders: [fountain, bench] };
  for (let seed = 1; seed <= 6; seed += 1) {
    const flock = new Flock(16, HOME, square, silent);
    flock.scatter(seed, new THREE.Vector3(20, 1.1, 28.2), 0, square);
    for (let time = 0; time < 100; time += DT) flock.update(DT, [], square);
    expect(flock.crumbs).toEqual([]);
    expect(flock.pigeons.filter(({ at }) => at.distanceTo(HOME.at) < HOME.furthest + 1).length).toBeGreaterThan(13);
  }
});

it("pigeons crowding round the same crumbs do not stand inside each other", () => {
  const flock = new Flock(16, HOME, world, silent);
  flock.scatter(3, new THREE.Vector3(30, 1.1, 30), 0, world);
  live(flock, 5);
  const grounded = flock.pigeons.filter(({ mood }) => mood.type !== "fly");
  const gaps = grounded.flatMap(({ at }, i) => grounded.slice(0, i).map((other) => at.distanceTo(other.at)));
  expect(Math.min(...gaps)).toBeGreaterThan(0.16);
});

it("pigeons come flying to crumbs across the town, eat them all and go home again", () => {
  const flock = new Flock(16, HOME, world, silent);
  const hand = new THREE.Vector3(70, 1.1, 50);
  const feeder = [new THREE.Vector3(70, 0, 50)];
  flock.scatter(3, hand, 0, world);
  expect(flock.crumbs.length).toBeGreaterThan(5);
  live(flock, 14, () => feeder);
  expect(flock.pigeons.filter(({ at }) => at.distanceTo(hand) < 5).length).toBeGreaterThan(5);
  live(flock, 25, () => feeder);
  expect(flock.crumbs).toEqual([]);
  live(flock, 60);
  expect(flock.pigeons.filter(({ at }) => at.distanceTo(HOME.at) < HOME.furthest + 1).length).toBe(16);
});

it("a runner scares them up, somebody standing still does not", () => {
  const flying = (flock: Flock) => flock.pigeons.filter(({ mood }) => mood.type === "fly").length;
  const calm = new Flock(16, HOME, world, silent);
  const beside = calm.pigeons[0]!.at.clone().add(new THREE.Vector3(0.9, 0, 0));
  live(calm, 1, () => [beside]);
  expect(calm.pigeons[0]!.mood.type).not.toBe("fly");
  const scared = new Flock(16, HOME, world, silent);
  const { x, z } = scared.pigeons[0]!.at;
  let most = 0;
  live(scared, 1.2, (time) => [new THREE.Vector3(x - 3 + time * 5, 0, z)], () => (most = Math.max(most, flying(scared))));
  expect(most).toBeGreaterThan(0);
});
