import { expect, it } from "vitest";
import { type Stander, Circles } from "./circles.ts";

const FRAME = 1 / 60;
const NOW = 1_766_000_000;

const stand = (id: string, x: number, z: number, more: Partial<Stander> = {}): Stander => ({ id, x, z, isFree: true, voice: 0, ...more });

function live(circles: Circles, people: readonly Stander[], seconds: number, from = NOW): void {
  for (let at = 0; at < seconds; at += FRAME) circles.step(people, from + at, FRAME);
}

const facing = ({ x, z }: Stander, yaw: number, to: Stander) => Math.cos(yaw - Math.atan2(to.x - x, to.z - z));

const pair = [stand("ann", 0, 0), stand("bob", 1.4, 0)] as const;

it("two people who stop beside each other turn to each other, not while they are only passing", () => {
  const circles = new Circles();
  live(circles, pair, 1);
  expect(circles.attendingOf("ann")).toBeNull();
  live(circles, pair, 1);
  expect(facing(pair[0], circles.attendingOf("ann")!.yaw, pair[1])).toBeCloseTo(1);
  expect(facing(pair[1], circles.attendingOf("bob")!.yaw, pair[0])).toBeCloseTo(1);
  expect(circles.attendingOf("ann")!.to).toBe("bob");
});

it.each([3, 5])("%d people face the middle they share", (count) => {
  const people = Array.from({ length: count }, (_, i) => stand(`p${i}`, Math.sin((i / count) * Math.PI * 2) * 1.05, Math.cos((i / count) * Math.PI * 2) * 1.05));
  const circles = new Circles();
  live(circles, people, 2);
  for (const person of people) expect(facing(person, circles.attendingOf(person.id)!.yaw, stand("middle", 0, 0))).toBeGreaterThan(0.99);
});

it("whoever walks off is out at once, and the others close the circle", () => {
  const people = [...pair, stand("cat", 0.7, 1.2)];
  const circles = new Circles();
  live(circles, people, 2);
  const left = [people[0]!, people[1]!, stand("cat", 0.7, 1.3)];
  live(circles, left, FRAME);
  expect(circles.attendingOf("cat")).toBeNull();
  expect(facing(people[0]!, circles.attendingOf("ann")!.yaw, people[1]!)).toBeCloseTo(1);
});

it("somebody busy, far away or alone is left in peace", () => {
  const circles = new Circles();
  live(circles, [stand("ann", 0, 0), stand("mop", 1, 0, { isFree: false }), stand("far", 0, 2.6)], 3);
  for (const id of ["ann", "mop", "far"]) expect(circles.attendingOf(id)).toBeNull();
});

it("everybody looks at whoever speaks and nods along, and the speaker does not nod", () => {
  const people = [stand("ann", 0, 0, { voice: 0.6 }), pair[1], stand("cat", 0.7, 1.2)];
  const circles = new Circles();
  live(circles, people, 2);
  let deepest = 0;
  for (let second = 0; second < 40; second += 0.1) {
    live(circles, people, FRAME, NOW + second);
    for (const id of ["bob", "cat"]) {
      const attending = circles.attendingOf(id)!;
      expect(attending.to).toBe("ann");
      deepest = Math.max(deepest, attending.nod);
    }
    expect(circles.attendingOf("ann")!.nod).toBe(0);
  }
  expect(deepest).toBeGreaterThan(0.08);
});

it("every screen shows the same glances, also one that joined later", () => {
  const people = [...pair, stand("cat", 0.7, 1.2), stand("dan", 1.6, 1.3)];
  const [early, late] = [new Circles(), new Circles()];
  live(early, people, 20, NOW);
  live(late, [...people].reverse(), 4, NOW + 16);
  const seen = new Set<string>();
  for (let second = 0; second < 30; second += 0.5) {
    for (const circles of [early, late]) live(circles, people, FRAME, NOW + 40 + second);
    for (const { id } of people) {
      expect(late.attendingOf(id)).toEqual(early.attendingOf(id));
      if (id === "ann") seen.add(early.attendingOf(id)!.to);
    }
  }
  expect(seen.size).toBe(3);
});

it("somebody who joins is welcomed with a look by all", () => {
  const circles = new Circles();
  live(circles, pair, 6);
  live(circles, [...pair, stand("cat", 0.7, 1.2)], 2);
  for (const id of ["ann", "bob"]) expect(circles.attendingOf(id)!.to).toBe("cat");
});
