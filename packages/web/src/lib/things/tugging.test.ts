import { WORLD_SCALE } from "@t3-office/protocol";
import * as THREE from "three";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { hang } from "./effects/ropes.ts";
import { otherEndOf, ROPE_LENGTH } from "./kinds/tugRope.ts";
import { stockOn } from "./stock.ts";
import { startTheClock, stopTheClock } from "./testing/standWith.ts";
import type { ThingStage } from "./thingStage.ts";
import { ThingStore } from "./thingStore.ts";
import { haul, Tugging } from "./tugging.ts";

const RED = "tug_rope:swing_set-1-9";
const BLUE = "tug_rope:swing_set-1-10";
const STEP = 1 / 60;

beforeEach(stopTheClock);
afterEach(startTheClock);

function match(gap: number) {
  const people = { ann: new THREE.Vector3(0, 0, 0), bob: new THREE.Vector3(gap, 0, 0) };
  const store = new ThingStore();
  const hold = (id: string, by: string) => store.update({ id, step: 0, place: { type: "held", by, isUsed: false } });
  hold(RED, "ann");
  hold(BLUE, "bob");
  const stage: Pick<ThingStage, "ropes"> = { ropes: [{ ids: [RED, BLUE], ends: [new THREE.Matrix4(), new THREE.Matrix4().makeTranslation(gap, 1, 0)] }] };
  const tuggings = { ann: new Tugging(store, stage, () => Object.entries(people)), bob: new Tugging(store, stage, () => Object.entries(people)) };
  const winners: string[] = [];
  const run = (seconds: number, walk: { readonly ann?: number; readonly bob?: number }, heaves: readonly string[] = []) => {
    for (let i = 0; i < seconds / STEP; i += 1) {
      if (i % 24 === 0) for (const id of heaves) store.signal({ id, signal: 1 });
      const moved = (["ann", "bob"] as const).map((name) => {
        const at = people[name];
        return tuggings[name].pullIn({ x: (at.x + (walk[name] ?? 0) * STEP) / WORLD_SCALE, y: at.z / WORLD_SCALE }, name, STEP);
      });
      people.ann.setX(moved[0]!.x * WORLD_SCALE);
      people.bob.setX(moved[1]!.x * WORLD_SCALE);
      tuggings.ann.live((at) => winners.push(at === people.bob ? "bob" : "ann"));
      vi.advanceTimersByTime(STEP * 1000);
    }
  };
  return { people, store, tugging: tuggings.ann, winners, run, gap: () => people.ann.distanceTo(people.bob) };
}

describe("a tug rope", () => {
  it("leaves both free while it is slack and never stretches when they part", () => {
    const { people, run, gap } = match(2);
    run(0.5, { bob: 1 });
    expect(people.ann.x).toBe(0);
    run(4, { ann: -4, bob: 4 });
    expect(gap()).toBeLessThan(ROPE_LENGTH + 0.2);
    expect(Math.abs(people.ann.x + people.bob.x - 2.5)).toBeLessThan(0.3);
  });

  it("drags along whoever stands still", () => {
    const { people, run } = match(ROPE_LENGTH);
    run(2, { bob: 3 });
    expect(people.ann.x).toBeGreaterThan(1.2);
  });

  it("is won by the one who heaves when both pull equally hard, once", () => {
    const { people, run, winners } = match(ROPE_LENGTH);
    run(6, { ann: -4, bob: 4 }, [BLUE]);
    expect(winners).toEqual(["bob"]);
    expect(people.ann.x + people.bob.x).toBeGreaterThan(ROPE_LENGTH);
  });

  it("holds nobody once one of them lets go, and slips out of the hands of who walks off with it", () => {
    const { store, tugging, people } = match(ROPE_LENGTH + 1);
    store.update({ id: BLUE, step: 0, place: { type: "left", since: 0, frame: { area: "hall", isEast: false, isSouth: false }, spot: { at: [ROPE_LENGTH + 1, 0, 0], turn: [0, 0, 0, 1] }, flight: null } });
    const spot = { x: people.ann.x, y: people.ann.z };
    expect(tugging.pullIn(spot, "ann", STEP)).toBe(spot);
    expect(tugging.slipsFrom("ann")).toBe(true);
    expect(tugging.slipsFrom("bob")).toBe(false);
  });

  it("never pulls anybody further than to the other end", () => {
    const pulled = haul(new THREE.Vector3(), new THREE.Vector3(ROPE_LENGTH + 0.5, 0, 0), 0, 1, STEP);
    expect(pulled.x).toBeGreaterThan(0);
    expect(pulled.x).toBeLessThan(0.6);
  });

  it("hangs between the hands, lies on the ground when slack and is straight when taut", () => {
    const world = { groundAt: () => 0 };
    const [low, far] = [new THREE.Vector3(0, 1, 0), new THREE.Vector3(1.5, 1, 0)];
    for (const { y } of hang(low, far, world, 0)) expect(y).toBeGreaterThan(0);
    expect(Math.min(...hang(low, far, world, 0).map(({ y }) => y))).toBeLessThan(0.05);
    for (const { y } of hang(low, new THREE.Vector3(ROPE_LENGTH, 1, 0), world, 0)) expect(y).toBeCloseTo(1, 5);
  });

  it("lies about in town with both ends, close enough to reach for two", () => {
    const ends = stockOn(["swing_set", "bleacher"].map((asset, i) => ({ asset, x: i * 40, y: 0, z: 0, rotY: i, scale: 1 }))).filter(({ id }) => id.startsWith("tug_rope:"));
    const pairs = ends.flatMap((end) => ends.filter(({ id }) => id === otherEndOf(end.id)).map((other) => [end, other] as const));
    expect(pairs.length).toBeGreaterThan(1);
    expect(pairs.length * 2).toBe(ends.length);
    for (const [a, b] of pairs) expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeLessThan(ROPE_LENGTH);
  });
});
