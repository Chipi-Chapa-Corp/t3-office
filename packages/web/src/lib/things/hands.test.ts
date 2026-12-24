import { createCollider, type ThingRequest, type ThingSignal, type ThingSpot, WORLD_SCALE } from "@t3-office/protocol";
import * as THREE from "three";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createMap } from "../physics/testing/officeMap.ts";
import type { OfficeSoundEngine } from "../soundEngine.ts";
import { Place } from "../world/place.ts";
import type { Placement } from "../world/plan.ts";
import { moveSpot, ThingAreas } from "./areas.ts";
import { KINDS } from "./catalog.ts";
import { type Crash, flyOverTheBar, partAfterHit, slip } from "./crash.ts";
import { letFly } from "./falling.ts";
import { roll } from "./flight.ts";
import { findSpot } from "./placing.ts";
import { stockOn } from "./stock.ts";
import { AT_REST } from "./thing.ts";
import { Things } from "./things.ts";
import { type HandsWorld, ThingHands } from "./thingHands.ts";
import { ThingStage } from "./thingStage.ts";
import { ThingStore } from "./thingStore.ts";

const layout = createMap(3, 3);
const areas = new ThingAreas(layout, new Place(layout, { width: 72, depth: 36, centerX: 36, centerZ: 84 }));
const HERE = { x: 36, z: 60 };
const wallAt = (x: number, z: number, top: number) => createCollider(x / WORLD_SCALE, z / WORLD_SCALE, 0.1 / WORLD_SCALE, 6 / WORLD_SCALE, top);
const body = { type: "round", radius: 0.14, bounce: 0.62, drag: 1.5 } as const;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["performance"] });
  vi.stubGlobal("Worker", class { postMessage(): void {} });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function standWith(kinds: readonly string[]) {
  const store = new ThingStore();
  const sounds = new Proxy({}, { get: () => () => undefined }) as OfficeSoundEngine;
  const carriageOf = () => ({ matrix: new THREE.Matrix4().makeTranslation(HERE.x, 1.1, HERE.z + 0.3), motion: AT_REST });
  const stage = new ThingStage(store, carriageOf, () => undefined);
  const sent: (ThingRequest | ThingSignal)[] = [];
  const hands = new ThingHands(store, stage, carriageOf, (request) => sent.push(request), () => sounds);
  stage.settle(kinds.map((kind, i) => ({ id: `${kind}:home`, x: HERE.x + i * 0.3, y: 0, z: HERE.z + 0.6, rotY: 0 })), areas);
  const world: HandsWorld = {
    selfId: "me",
    self: { x: HERE.x / WORLD_SCALE, y: HERE.z / WORLD_SCALE, vx: 0, vy: 0, angle: 0, facing: "down", sittingOnId: null },
    elevation: 0,
    aim: 0.5,
    areas,
    isBusy: false,
    colliders: [],
    groundAt: () => 0,
  };
  const pass = (ms: number) => {
    vi.advanceTimersByTime(ms);
    stage.animate();
    stage.refresh(null);
  };
  const press = (key: "E" | "Q", ms = 1_000) => {
    pass(0);
    (key === "E" ? hands.pressUse : hands.pressCarry).call(hands, world, Infinity);
    pass(ms);
    hands.live(world);
  };
  return { store, stage, hands, world, sent, press, pass };
}

describe("using what is in the hands", () => {
  it("waters what was eaten back onto its plant, and nothing that was never planted", () => {
    const { store, press, sent } = standWith(["watering_can", "tomato", "apple"]);
    for (const id of ["tomato:home", "apple:home"]) store.update({ id, step: 0, place: { type: "gone", since: 0 } });
    press("E");
    press("E");
    expect(sent.at(-1)).toEqual({ type: "water_things", id: "watering_can:home", ids: ["tomato:home"] });
    expect(store.get("tomato:home")).toBeNull();
    expect(store.get("apple:home")).not.toBeNull();
  });

  it("eats an apple bite by bite until it is gone", () => {
    const { store, press } = standWith(["apple"]);
    press("E");
    expect(store.heldBy("me")).toMatchObject({ id: "apple:home", step: 0 });
    const { use } = KINDS.apple!;
    for (let bite = 1; use.type === "eat" && bite < use.bites; bite += 1) {
      press("E");
      expect(store.heldBy("me")?.step).toBe(bite);
    }
    press("E");
    expect(store.get("apple:home")?.place.type).toBe("gone");
  });

  it("opens a book, turns its pages, closes it and only then puts it down", () => {
    const { store, press } = standWith(["book"]);
    for (const [key, held] of [["Q", { step: 0, isUsed: false }], ["E", { step: 0, isUsed: true }], ["E", { step: 1, isUsed: true }], ["Q", { step: 1, isUsed: false }]] as const) {
      press(key);
      expect(store.heldBy("me")).toMatchObject(held);
    }
    press("Q");
    expect(store.get("book:home")).toMatchObject({ step: 1, place: { type: "left" } });
  });

  it("wears a hat with the hands free for something else, and takes it off again", () => {
    const { store, press } = standWith(["straw_hat", "book"]);
    press("E");
    press("E");
    expect(store.wornBy("me")).toBe("straw_hat:home");
    press("Q");
    expect(store.heldBy("me")?.id).toBe("book:home");
    press("Q");
    store.update({ id: "book:home", step: 0, place: { type: "held", by: "bob", isUsed: false } });
    press("Q");
    expect(store.heldBy("me")?.id).toBe("straw_hat:home");
  });

  it("throws a ball out of the hands, ahead, and lets anybody in its way kick it on", () => {
    const { store, stage, hands, world, sent, press, pass } = standWith(["ball"]);
    press("E");
    press("E", 0);
    const thrown = sent.at(-1)!;
    if (thrown.type !== "put_thing") throw new Error("the ball was not let go");
    const origin = areas.originOf(thrown.frame)!;
    const path = thrown.flight!.map((spot) => moveSpot(spot, origin, 1));
    expect(path[0]!.at[1]).toBeCloseTo(1.1, 3);
    expect(path.at(-1)!.at[2]).toBeGreaterThan(HERE.z + 5);
    expect(path.at(-1)).toEqual(moveSpot(thrown.spot, origin, 1));

    pass(20_000);
    const [x, , z] = stage.loose[0]!.spot.at;
    Object.assign(world.self, { x: x / WORLD_SCALE, y: (z - 0.3) / WORLD_SCALE, vy: 6 / WORLD_SCALE });
    hands.live(world);
    expect(sent.at(-1)?.type).toBe("kick_thing");
    pass(20_000);
    expect(stage.loose[0]!.spot.at[2]).toBeGreaterThan(z + 1);
    expect(store.heldBy("me")).toBeNull();
  });

  it("plays a guitar: number keys strum while playing and mean nothing otherwise", () => {
    const { hands, world, sent, press } = standWith(["dreadnought"]);
    press("E");
    expect(hands.pressSignal("Digit2", world)).toBe(false);
    press("E");
    expect(hands.hint(world, Infinity)?.keys).toContainEqual(["1-8", "Strum"]);
    expect(hands.pressSignal("Digit9", world)).toBe(false);
    expect(hands.pressSignal("Digit2", world)).toBe(true);
    expect(sent.at(-1)).toEqual({ type: "signal_thing", id: "dreadnought:home", signal: 1 });
    press("E");
    expect(hands.pressSignal("Digit2", world)).toBe(false);
  });
});

describe("a guitar somebody else plays", () => {
  const id = "dreadnought:home";
  const heldBy = (by: string, isUsed: boolean) => ({ id, step: 0, place: { type: "held", by, isUsed } }) as const;

  function listenTo(distance: number) {
    const heard: string[] = [];
    const sounds = new Proxy({}, { get: (_, name: string) => () => heard.push(name) }) as OfficeSoundEngine;
    const store = new ThingStore();
    const things = new Things(store, () => undefined, () => sounds, () => undefined);
    vi.spyOn(things.bearers, "carriageOf").mockReturnValue({ matrix: new THREE.Matrix4().makeTranslation(HERE.x + distance, 1, HERE.z), motion: AT_REST });
    const { world } = standWith([]);
    things.live(world);
    store.update(heldBy("bob", true));
    store.signal({ id, signal: 0 });
    things.live(world);
    return { heard, store, things, world };
  }

  it("is heard nearby and not across the town", () => {
    expect(listenTo(3).heard).toEqual(["playInstrument"]);
    expect(listenTo(60).heard).toEqual([]);
  });

  it("falls silent once, as soon as the player lowers it or lets go", () => {
    for (const next of [heldBy("bob", false), { id, step: 0, place: { type: "worn", by: "bob" } } as const]) {
      const { heard, store, things, world } = listenTo(3);
      store.update(next);
      things.live(world);
      things.live(world);
      expect(heard).toEqual(["playInstrument", "hushInstrument"]);
    }
  });
});

describe("a flight", () => {
  const throwAt = (vx: number, vy: number, vz: number, colliders: HandsWorld["colliders"], groundAt = (_x: number, _z: number) => 0) =>
    roll({ at: new THREE.Vector3(0, 1.2, 0), turn: new THREE.Quaternion(), velocity: new THREE.Vector3(vx, vy, vz), spin: new THREE.Vector3() }, body, { colliders, groundAt });

  it("bounces off a wall instead of going through, but clears a low one", () => {
    const high = throwAt(8, 3, 0, [wallAt(4, 0, 3)]);
    for (const { at } of high) expect(at[0]).toBeLessThan(4 - 0.1 - body.radius + 0.02);
    expect(high.at(-1)!.at[0]).toBeLessThan(Math.max(...high.map(({ at }) => at[0])) - 0.3);
    expect(throwAt(8, 5, 0, [wallAt(4, 0, 0.6)]).at(-1)!.at[0]).toBeGreaterThan(4.3);
  });

  it("comes to rest on the ground after bouncing lower every time, never below it", () => {
    for (const ground of [(_: number) => 0, (x: number) => (x > 2 ? -0.36 : 0), (x: number) => Math.max(0, x - 3) * 0.2]) {
      const path = throwAt(6, 5, 1, [], ground);
      for (const { at } of path) expect(at[1]).toBeGreaterThan(ground(at[0]) + body.radius - 0.002);
      const last = path.at(-1)!;
      expect(last.at[1]).toBeLessThan(ground(last.at[0]) + body.radius + 0.02);
      expect(path.length).toBeGreaterThan(20);
    }
    const heights = throwAt(4, 5, 0, []).map(({ at }) => at[1]);
    const peaks = heights.filter((y, i) => i > 0 && y > heights[i - 1]! && y >= (heights[i + 1] ?? Infinity));
    expect(peaks.length).toBeGreaterThan(2);
    for (let i = 1; i < peaks.length; i += 1) expect(peaks[i]!).toBeLessThan(peaks[i - 1]!);
  });
});

describe("a crash", () => {
  const bicycle = KINDS.bicycle!;
  const flat = { colliders: [], groundAt: () => 0 };
  const heightOf = ({ turn }: ThingSpot) => new THREE.Vector3(0, 1, 0).applyQuaternion(new THREE.Quaternion(...turn)).y;
  const fall = ({ thing }: Pick<Crash, "thing">, yaw: number, world: Pick<HandsWorld, "colliders" | "groundAt"> = flat) =>
    letFly(bicycle, { at: new THREE.Vector3(), turn: new THREE.Quaternion().setFromEuler(new THREE.Euler(0, yaw, 0)), ...thing }, world);
  const hits = [-1.1, -0.3, 0.2, 1].flatMap((aside) =>
    [4, 7, 10].map((speed) => partAfterHit({ vx: 0, vz: speed * 0.95, up: 2 + speed * 0.45, yaw: 0, aside })),
  );

  it("sends the person one way and the bicycle the other, and it ends up lying down", () => {
    for (const hit of hits) {
      for (const yaw of [0, 1.4, 3, -1.7]) {
        const end = fall(hit, yaw).at(-1)!;
        expect(Math.sign(end.at[0])).toBe(-Math.sign(hit.person.vx));
        expect(Math.hypot(end.at[0], end.at[2])).toBeGreaterThan(1.5);
        expect(Math.abs(heightOf(end))).toBeLessThan(0.5);
        expect(end.at[1]).toBeLessThan(0.4);
      }
    }
  });

  it("falls on either side, and tumbles without jumps on the way", () => {
    const paths = hits.flatMap((hit) => [1.5, -1.6].map((yaw) => fall(hit, yaw)));
    const sides = paths.map((path) => Math.sign(new THREE.Vector3(1, 0, 0).applyQuaternion(new THREE.Quaternion(...path.at(-1)!.turn)).y));
    expect(new Set(sides)).toEqual(new Set([-1, 1]));
    for (const path of paths) {
      path.slice(1).forEach(({ at }, i) => expect(new THREE.Vector3(...at).distanceTo(new THREE.Vector3(...path[i]!.at))).toBeLessThan(0.9));
      path.slice(1).forEach(({ turn }, i) => expect(new THREE.Quaternion(...turn).angleTo(new THREE.Quaternion(...path[i]!.turn))).toBeLessThan(0.9));
    }
  });

  it("stays on this side of a wall, on the ground, and out of what stands there", () => {
    for (const hit of hits) {
      const wall = wallAt(-3, 0, 3);
      const path = fall(hit, 0.6, { colliders: [wall], groundAt: () => -0.2 });
      for (const { at } of path) expect(at[0]).toBeGreaterThan(-3);
      const end = path.at(-1)!;
      expect(end.at[1]).toBeGreaterThan(-0.21);
      expect(end.at[1]).toBeLessThan(0.2);
    }
  });

  it("throws the rider over the bar and leaves the bicycle by the wall", () => {
    const { person, thing } = flyOverTheBar(0, 6);
    expect(person.vz).toBeGreaterThan(2);
    expect(person.up).toBeGreaterThan(3);
    const end = fall({ thing }, 0, { colliders: [createCollider(0, 1.1 / WORLD_SCALE, 6 / WORLD_SCALE, 0.1 / WORLD_SCALE, 3)], groundAt: () => 0 }).at(-1)!;
    expect(end.at[2]).toBeLessThan(0.6);
    expect(Math.abs(heightOf(end))).toBeLessThan(0.5);
  });

  it("leaves the hands of whoever is knocked down, once, and can be taken again where it fell", () => {
    const { hands, world, sent, stage, press, pass } = standWith(["bicycle"]);
    press("E");
    hands.lose(world, slip(3, 0));
    hands.lose(world, slip(3, 0));
    expect(sent.filter(({ type }) => type === "put_thing")).toHaveLength(1);
    pass(10_000);
    expect(stage.loose.map(({ id }) => id)).toEqual(["bicycle:home"]);
    expect(stage.loose[0]!.colliders.length).toBeGreaterThan(0);
  });
});

describe("putting small things down", () => {
  const spec = KINDS.book!;
  const lay = (colliders: HandsWorld["colliders"]): ThingSpot => findSpot(spec, spec.rests.put, { x: 0, z: 0, yaw: 0 }, { colliders, groundAt: () => 0 })!;
  const block = (x: number, z: number, half: number, top: number) => createCollider(x / WORLD_SCALE, z / WORLD_SCALE, half / WORLD_SCALE, half / WORLD_SCALE, top);

  it("uses the table in front, beside what stands on it, and the floor where there is no table", () => {
    expect(lay([]).at).toEqual([0, spec.rests.put.lift, 0]);
    expect(lay([block(0, 0, 0.8, 0.75)]).at[1]).toBeCloseTo(0.75 + spec.rests.put.lift);
    const beside = lay([block(0, 0, 0.8, 0.75), block(0, 0, 0.2, 1.6)]);
    expect(beside.at[1]).toBeCloseTo(0.75 + spec.rests.put.lift);
    expect(Math.hypot(beside.at[0], beside.at[2])).toBeGreaterThan(0.2);
  });

  it("never ends up inside something tall", () => {
    const { at } = lay([block(0, 0, 0.5, 2.4)]);
    expect(Math.max(Math.abs(at[0]), Math.abs(at[2]))).toBeGreaterThan(0.5 + spec.halfLength * 0.7);
  });
});

describe("stock", () => {
  it("lies on the prop it belongs to however that is turned, under names that do not depend on where it stands", () => {
    const stall = (x: number, rotY: number): Placement => ({ asset: "stall_fruit", x, y: 0.1, z: 5, rotY, scale: 1 });
    const [here, there] = [stockOn([stall(3, 0)]), stockOn([stall(40, 1.2)])];
    expect(new Set(here.map(({ id }) => id)).size).toBe(here.length);
    expect(there.map(({ id }) => id)).toEqual(here.map(({ id }) => id));
    here.forEach((home, i) => expect(Math.hypot(home.x - 3, home.z - 5)).toBeCloseTo(Math.hypot(there[i]!.x - 40, there[i]!.z - 5)));
  });
});
