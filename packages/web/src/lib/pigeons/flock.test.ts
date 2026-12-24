import { createCollider, distanceToCollider, WORLD_SCALE } from "@t3-office/protocol";
import * as THREE from "three";
import { expect, it } from "vitest";
import { Flock } from "./flock.ts";

const DT = 1 / 30;
const HOME = { at: new THREE.Vector3(20, 0, 20), nearest: 3.4, furthest: 7.5 };
const fountain = createCollider(20 / WORLD_SCALE, 20 / WORLD_SCALE, 2.6 / WORLD_SCALE, 2.6 / WORLD_SCALE, 1.7);
const world = { colliders: [fountain], rise: 0, groundAt: () => 0 };
const silent = { flutter: () => undefined, peck: () => undefined };

function live(flock: Flock, seconds: number, people: (time: number) => readonly (readonly [string, THREE.Vector3])[] = () => [], each = () => undefined as void): void {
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
  const feeder = [["feeder", new THREE.Vector3(70, 0, 50)]] as const;
  flock.scatter(3, hand, 0, world);
  expect(flock.crumbs.length).toBeGreaterThan(5);
  live(flock, 14, () => feeder);
  expect(flock.pigeons.filter(({ at }) => at.distanceTo(hand) < 5).length).toBeGreaterThan(5);
  live(flock, 25, () => feeder);
  expect(flock.crumbs).toEqual([]);
  live(flock, 60);
  expect(flock.pigeons.filter(({ at }) => at.distanceTo(HOME.at) < HOME.furthest + 1).length).toBe(16);
});

const flying = (flock: Flock) => flock.pigeons.filter(({ mood }) => mood.type === "fly").length;

it("somebody standing still does not scare them", () => {
  const flock = new Flock(16, HOME, world, silent);
  const beside = flock.pigeons[0]!.at.clone().add(new THREE.Vector3(0.9, 0, 0));
  live(flock, 1, () => [["friend", beside]]);
  expect(flock.pigeons[0]!.mood.type).not.toBe("fly");
});

it.each([
  ["jogging", 5],
  ["at full speed", 340 * WORLD_SCALE],
  ["at full speed after a coffee", 390 * WORLD_SCALE],
])("somebody running %s scares up whoever is on the way", (_, pace) => {
  const flock = new Flock(16, HOME, world, silent);
  const [first] = flock.pigeons;
  const { x, z } = first!.at;
  let most = 0;
  live(flock, 6 / pace, (time) => [["runner", new THREE.Vector3(x - 3 + time * pace, 0, z)]], () => (most = Math.max(most, flying(flock))));
  expect(most).toBeGreaterThan(0);
  expect(first!.mood.type).toBe("fly");
});

it("somebody who appears beside them out of nowhere, or leaves a friend behind, does not", () => {
  const flock = new Flock(16, HOME, world, silent);
  const [ann, bob] = [new THREE.Vector3(1.2, 0, 0), new THREE.Vector3(1.2, 0, 1.4)].map((aside) => flock.pigeons[0]!.at.clone().add(aside));
  const away = new THREE.Vector3(60, 0, 60);
  live(flock, 0.4, (time) => (time < 0.2 ? [["ann", away], ["bob", bob!]] : time < 0.3 ? [["ann", ann!], ["bob", bob!]] : [["bob", bob!]]), () => expect(flying(flock)).toBe(0));
});
