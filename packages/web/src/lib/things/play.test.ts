import { createCollider, type ThingSpot, WORLD_SCALE } from "@t3-office/protocol";
import * as THREE from "three";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { moveSpot } from "./areas.ts";
import type { Goal } from "./goals.ts";
import { areas, HERE, standWith, startTheClock, stopTheClock } from "./testing/standWith.ts";

const binAt = (side: number, ahead: number): Goal => ({ kind: "bin", radius: 0.19, at: new THREE.Vector3(HERE.x + side, 0.82, HERE.z + ahead) });
const pool: Goal = { kind: "pool", radius: 2, at: new THREE.Vector3(HERE.x + 0.5, 0.46, HERE.z + 4) };

beforeEach(stopTheClock);
afterEach(startTheClock);

function finish(stand: ReturnType<typeof standWith>, portions: number): void {
  for (let i = 0; i <= portions; i += 1) stand.press("E", 2_000);
}

function flightOf({ sent }: ReturnType<typeof standWith>): ThingSpot[] {
  const request = sent.at(-1)!;
  const landing = request.type === "finish_thing" ? request.departure : request.type === "put_thing" ? request : null;
  const origin = areas.originOf(landing!.frame)!;
  return landing!.flight!.map((spot) => moveSpot(spot, origin, 1));
}

describe("a bin", () => {
  it.each([1.2, 3, 5, 8])("takes an empty cup thrown at it from %s m, over the rim and not through the side", (away) => {
    const stand = standWith(["coffee"], { goals: [binAt(0.1, away)] });
    finish(stand, 6);
    stand.press("E", 0);
    const path = flightOf(stand);
    const inside = path.findIndex(({ at }) => Math.hypot(at[0] - HERE.x - 0.1, at[2] - HERE.z - away) < 0.25);
    expect(path[inside]!.at[1]).toBeGreaterThan(0.8);
    expect(path.at(-1)!.at[1]).toBeLessThan(0.5);
    stand.pass(5_000);
    expect(stand.scored).toEqual(["coffee:home bin"]);
    expect(stand.store.get("coffee:home")?.place.type).toBe("gone");
  });

  it("is missed by whoever aims past it, and the cup stays on the ground for somebody to pick up", () => {
    const stand = standWith(["coffee"], { goals: [binAt(0.9, 4)] });
    finish(stand, 6);
    stand.press("E", 8_000);
    expect(stand.scored).toEqual([]);
    expect(stand.stage.loose.map(({ id }) => id)).toEqual(["coffee:home"]);
  });

  it("is not for full cups", () => {
    const stand = standWith(["coffee"], { goals: [binAt(0, 3)] });
    finish(stand, 2);
    expect(stand.store.heldBy("me")).toMatchObject({ step: 2 });
  });
});

describe("a coin", () => {
  it("lands flat in the fountain, stays there for everybody to see and is nobody's to take", () => {
    const stand = standWith(["coin"], { goals: [pool] });
    stand.press("E");
    stand.press("E", 0);
    const last = flightOf(stand).at(-1)!;
    expect(Math.hypot(last.at[0] - pool.at.x, last.at[2] - pool.at.z)).toBeLessThan(pool.radius + 0.01);
    expect(last.at[1]).toBeCloseTo(pool.at.y, 3);
    expect(Math.abs(last.turn[3])).toBeCloseTo(1, 3);
    stand.pass(5_000);
    expect(stand.scored).toEqual(["coin:home pool"]);
    expect(stand.stage.sunk.map(({ id }) => id)).toEqual(["coin:home"]);
    expect(stand.stage.loose).toEqual([]);
  });

  it("falls to the ground when there is no water ahead", () => {
    const stand = standWith(["coin"], { goals: [{ ...pool, at: pool.at.clone().setZ(HERE.z - 5) }] });
    stand.press("E");
    stand.press("E", 8_000);
    expect(stand.stage.loose.map(({ id }) => id)).toEqual(["coin:home"]);
  });
});

describe("thrown to a friend", () => {
  it.each([["frisbee", 4, 0.6], ["frisbee", 9, -1.5], ["frisbee", 16, 3], ["frisbee", 20, -2], ["ball", 4, 0.6], ["ball", 7, 1], ["ball", 10, -1.5], ["ball", 16, 2], ["ball", 20, -2]])("a %s comes to the chest %s m away", (kind, ahead, side) => {
    const friend = new THREE.Vector3(HERE.x + side, 0, HERE.z + ahead);
    const stand = standWith([kind], { people: [new THREE.Vector3(HERE.x, 0, HERE.z), friend] });
    stand.press("E");
    stand.press("E", 300);
    const nearest = flightOf(stand).reduce((a, b) => (Math.hypot(b.at[0] - friend.x, b.at[2] - friend.z) < Math.hypot(a.at[0] - friend.x, a.at[2] - friend.z) ? b : a));
    expect(Math.hypot(nearest.at[0] - friend.x, nearest.at[2] - friend.z)).toBeLessThan(0.6);
    expect(nearest.at[1]).toBeGreaterThan(0.8);
    expect(nearest.at[1]).toBeLessThan(1.9);
  });
});

describe("catching", () => {
  function comingAt(seconds: number) {
    const stand = standWith(["frisbee"]);
    const from = { x: HERE.x, z: HERE.z + 10 };
    const { frame, origin } = areas.frameAt(from.x, from.z);
    const flight = Array.from({ length: 41 }, (_, i) => moveSpot({ at: [from.x, 1.2, from.z - i * 0.5], turn: [0, 0, 0, 1] }, origin, -1));
    stand.store.update({ id: "frisbee:home", step: 0, place: { type: "held", by: "bob", isUsed: false } });
    stand.pass(0);
    stand.store.update({ id: "frisbee:home", step: 0, place: { type: "left", since: 0, frame, spot: flight.at(-1)!, flight } });
    stand.pass(seconds * 1000);
    return stand;
  }

  it("is offered while the frisbee is on its way, not before and not after", () => {
    for (const [seconds, isOffered] of [[0, true], [0.6, true], [1.3, false]] as const) {
      const { hands, world } = comingAt(seconds);
      expect(hands.hint(world, Infinity)?.keys[0]?.[1] === "Catch", `${seconds} s`).toBe(isOffered);
    }
  });

  it("waits with open hands and closes them when the frisbee is there", () => {
    const { store, stage, hands, world, pass } = comingAt(0.5);
    hands.pressUse(world, Infinity);
    expect(store.heldBy("me")).toBeNull();
    let caughtAfter = 0;
    while (!store.heldBy("me") && caughtAfter < 1_000) {
      pass(16);
      caughtAfter += 16;
      hands.live(world);
    }
    expect(store.heldBy("me")?.id).toBe("frisbee:home");
    const at = new THREE.Vector3().setFromMatrixPosition(stage.caughtAt("frisbee:home")!);
    expect(Math.hypot(at.x - HERE.x, at.z - HERE.z)).toBeLessThan(0.6);
    expect(world.self.angle).toBe(0);
  });

  it.each([
    ["stands and looks at it", {}, true],
    ["looks half aside", { angle: 0.9 }, true],
    ["has their back to it", { angle: 3 }, false],
    ["walks", { vy: 4 / WORLD_SCALE }, false],
    ["stands an arm's length aside", { x: (HERE.x + 0.9) / WORLD_SCALE }, false],
  ])("needs no press from somebody in its way who %s", (_how, stance, isCaught) => {
    const { store, hands, world, pass } = comingAt(0.5);
    Object.assign(world.self, stance);
    for (let i = 0; i < 100; i += 1) {
      pass(16);
      hands.live(world);
    }
    expect(store.heldBy("me") !== null).toBe(isCaught);
  });

  it("counts a rally until somebody picks it up from the ground", () => {
    const { store, pass } = comingAt(0.5);
    const held = (by: string) => store.update({ id: "frisbee:home", step: 0, place: { type: "held", by, isUsed: false } });
    const { place } = store.get("frisbee:home")!;
    held("me");
    expect(store.rallyOf("frisbee:home")).toBe(1);
    store.update({ id: "frisbee:home", step: 0, place });
    pass(400);
    held("bob");
    expect(store.rallyOf("frisbee:home")).toBe(2);
    store.update({ id: "frisbee:home", step: 0, place });
    pass(5_000);
    held("me");
    expect(store.rallyOf("frisbee:home")).toBe(0);
  });
});

it("a wall between friends still stops the ball", () => {
  const stand = standWith(["ball"], { people: [new THREE.Vector3(HERE.x, 0, HERE.z + 8)] });
  Object.assign(stand.world, { colliders: [createCollider(HERE.x / WORLD_SCALE, (HERE.z + 4) / WORLD_SCALE, 6 / WORLD_SCALE, 0.1 / WORLD_SCALE, 6)] });
  stand.press("E");
  stand.press("E", 300);
  expect(Math.max(...flightOf(stand).map(({ at }) => at[2]))).toBeLessThan(HERE.z + 4);
});
