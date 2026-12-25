import { createCollider, FinishThingSchema, TakeThingSchema, type ThingSpot, WORLD_SCALE } from "@t3-office/protocol";
import * as THREE from "three";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AcousticPoint } from "../audio/acoustics.ts";
import { BenchStore } from "../benchStore.ts";
import { ParticlePool3D } from "../particlePool3d.ts";
import type { OfficeSoundEngine } from "../soundEngine.ts";
import { Kit } from "../world/kitMesh.ts";
import type { Placement } from "../world/plan.ts";
import { openWorkshop } from "../world/workshop.ts";
import { moveSpot } from "./areas.ts";
import { KINDS } from "./catalog.ts";
import { type Crash, flyOverTheBar, partAfterHit, slip } from "./crash.ts";
import { letFly } from "./falling.ts";
import { roll } from "./flight.ts";
import { glide } from "./glide.ts";
import { Shelves } from "./goods.ts";
import { rideOf, rideUnderFeet } from "./ownRide.ts";
import { findSpot } from "./placing.ts";
import { collideThing, overlap } from "./spots.ts";
import { stockOn } from "./stock.ts";
import { AT_REST } from "./thing.ts";
import { CELL, Surface } from "./surface.ts";
import { Things } from "./things.ts";
import type { HandsWorld } from "./thingHands.ts";
import { ThingStore } from "./thingStore.ts";
import { areas, HERE, standWith, startTheClock, stopTheClock } from "./testing/standWith.ts";

const CALM_AIR = { dt: 1 / 60, rain: 0, clock: 0, particles: new ParticlePool3D(new THREE.Scene()), facing: new THREE.Quaternion(), coverOf: () => "sky" as const, isForDucks: () => false, concert: { broadcasts: [], breath: null, beatAt: () => null } };
const wallAt = (x: number, z: number, top: number) => createCollider(x / WORLD_SCALE, z / WORLD_SCALE, 0.1 / WORLD_SCALE, 6 / WORLD_SCALE, top);
const TIP = { columns: [0], rows: [Math.round(0.85 / CELL)], outs: [0.15], span: [0, 0] };
const body = { type: "round", radius: 0.14, bounce: 0.62, drag: 1.5 } as const;

beforeEach(stopTheClock);
afterEach(startTheClock);

describe("using what is in the hands", () => {
  it("waits with empty hands for the shape of a good, and gives it back when no shelf knows it", () => {
    const { store, stage, hands, world, press, pass, sent } = standWith(["apple"]);
    const lost = "goods:shelf_of_yesterday-0-0-0-1";
    store.update({ id: lost, step: 0, place: { type: "held", by: "me", isUsed: true } });
    pass(100);
    hands.live(world);
    expect(hands.hint(world, Infinity)).toBeNull();
    press("E");
    press("Q");
    expect(sent).toEqual([]);
    expect(store.heldBy("me")?.id).toBe(lost);
    stage.stock("town", new Shelves(new Kit(openWorkshop("town")), () => null));
    hands.live(world);
    expect(sent).toEqual([{ type: "return_thing", id: lost }]);
    press("E");
    expect(store.heldBy("me")?.id).toBe("apple:home");
  }, 20_000);

  it("does not reach through the ground into the room below, nor out of it", () => {
    const { store, hands, world, press } = standWith(["apple"]);
    for (const isDownstairs of [(_x: number, z: number) => z > HERE.z + 0.3, (_x: number, z: number) => z < HERE.z + 0.3]) {
      const apart = { ...world, isDownstairs };
      expect(hands.noticed(apart, Infinity)).toBeNull();
      hands.pressUse(apart, Infinity);
      expect(store.heldBy("me")).toBeNull();
    }
    press("E");
    expect(store.heldBy("me")?.id).toBe("apple:home");
  });

  it("waters what was eaten back onto its plant, and nothing that was never planted", () => {
    const { store, press, sent } = standWith(["watering_can", "tomato", "apple"]);
    for (const id of ["tomato:home", "apple:home"]) store.update({ id, step: 0, place: { type: "gone", since: 0, departure: null } });
    press("E");
    press("E");
    expect(sent.at(-1)).toEqual({ type: "water_things", id: "watering_can:home", ids: ["tomato:home"] });
    expect(store.get("tomato:home")).toBeNull();
    expect(store.get("apple:home")).not.toBeNull();
  });

  it("eats an apple bite by bite until only the core is left to throw away", () => {
    const { store, hands, world, press } = standWith(["apple"]);
    press("E");
    expect(store.heldBy("me")).toMatchObject({ id: "apple:home", step: 0 });
    const { use } = KINDS.apple!;
    for (let bite = 1; use.type === "consume" && bite <= use.portions; bite += 1) {
      press("E");
      expect(store.heldBy("me")?.step).toBe(bite);
    }
    expect(hands.hint(world, Infinity)?.keys[0]).toEqual(["E", "Throw away"]);
    press("E", 0);
    expect(store.get("apple:home")).toMatchObject({ step: 4, place: { type: "left", flight: expect.any(Array) } });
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
    press("E", 300);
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

  it("throws a frisbee low enough to be caught out of the air", () => {
    const { store, stage, world, sent, press, pass } = standWith(["frisbee"]);
    press("E");
    press("E", 0);
    const thrown = sent.at(-1)!;
    if (thrown.type !== "put_thing") throw new Error("the frisbee was not let go");
    expect(Math.max(...thrown.flight!.map(({ at }) => at[1]))).toBeLessThan(2.6);
    pass(900);
    const [x, y, z] = stage.loose[0]!.spot.at;
    expect(y).toBeGreaterThan(1);
    Object.assign(world.self, { x: x / WORLD_SCALE, y: (z + 0.6) / WORLD_SCALE });
    press("E", 60);
    expect(store.heldBy("me")?.id).toBe("frisbee:home");
  });

  it("opens an umbrella with the first press and closes it with the next, and only then puts it down", () => {
    const { store, hands, world, press } = standWith(["umbrella"]);
    press("E");
    for (const isUsed of [true, false, true]) {
      press("E");
      expect(store.heldBy("me")).toMatchObject({ isUsed });
    }
    expect(hands.hint(world, Infinity)?.keys).toEqual([["E", "Close"]]);
    press("Q");
    expect(store.heldBy("me")).toMatchObject({ isUsed: false });
    press("Q");
    expect(store.get("umbrella:home")?.place.type).toBe("left");
  });

  it("blows bubbles with every press, each a breath of its own", () => {
    const { store, press } = standWith(["bubbles"]);
    press("E");
    for (const step of [1, 2, 3]) {
      press("E");
      expect(store.heldBy("me")).toMatchObject({ step, isUsed: true });
    }
    press("Q");
    expect(store.heldBy("me")).toMatchObject({ step: 3, isUsed: false });
  });

  it("lights a sparkler on a burning one held close, and burns it down to nothing", () => {
    const { store, stage, hands, world, press, pass } = standWith(["sparkler"]);
    press("E");
    store.update({ id: "sparkler:bob", step: 0, place: { type: "held", by: "bob", isUsed: false } });
    pass(100);
    hands.live(world);
    expect(store.heldBy("me")).toMatchObject({ isUsed: false });
    store.update({ id: "sparkler:bob", step: 1, place: { type: "held", by: "bob", isUsed: true } });
    pass(100);
    hands.live(world);
    expect(store.heldBy("me")).toMatchObject({ isUsed: true });
    expect(stage.carried).toHaveLength(2);
    const { use } = KINDS.sparkler!;
    if (use.type !== "raise") throw new Error("a sparkler is held up");
    pass(use.seconds * 900);
    hands.live(world);
    expect(store.heldBy("me")).not.toBeNull();
    pass(use.seconds * 200);
    hands.live(world);
    expect(store.get("sparkler:home")?.place.type).toBe("gone");
  });

  it("loses a balloon to the sky when its owner is knocked down", () => {
    const { store, hands, world, press } = standWith(["party_balloon"]);
    press("E");
    hands.lose(world, slip(3, 0));
    expect(store.get("party_balloon:home")?.place).toMatchObject({ type: "gone", departure: { flight: expect.any(Array) } });
  });

  it("lets a balloon go for good: it rises where nobody can take it, and is no more", () => {
    const { store, stage, sent, press, pass } = standWith(["party_balloon"]);
    press("E");
    press("E", 0);
    const { departure } = FinishThingSchema.parse(sent.at(-1));
    const heights = departure!.flight.map(({ at }) => at[1]);
    expect(heights.every((height, i) => i === 0 || height > heights[i - 1]!)).toBe(true);
    expect(heights.at(-1)).toBeGreaterThan(12);
    pass(2_000);
    expect(store.heldBy("me")).toBeNull();
    expect(stage.loose).toEqual([]);
    pass(20_000);
    expect(store.get("party_balloon:home")?.place.type).toBe("gone");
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

describe("a skateboard", () => {
  it("is stepped on where it lies, picked up under the arm, dropped under the feet again and put down", () => {
    const { store, hands, world, press } = standWith(["skateboard"]);
    press("E");
    expect(store.heldBy("me")).toMatchObject({ id: "skateboard:home", isUsed: true });
    expect(world.self.y * WORLD_SCALE).toBeCloseTo(HERE.z + 0.6);
    press("E");
    expect(store.heldBy("me")?.isUsed).toBe(false);
    expect(hands.skatingOf("me")).toBeNull();
    press("E");
    expect(hands.skatingOf("me")).not.toBeNull();
    press("Q");
    expect(store.get("skateboard:home")?.place.type).toBe("left");
  });

  it("jumps from the ground for everybody at once, and shows its own trick without waiting for the echo", () => {
    const { store, hands, world, sent, press } = standWith(["skateboard"]);
    press("E");
    expect(hands.pressSignal("Space", world)).toBe(true);
    const jump = { type: "signal_thing", id: "skateboard:home", signal: 0 } as const;
    expect(sent.at(-1)).toEqual(jump);
    vi.advanceTimersByTime(80);
    store.hearSignal(jump);
    expect(store.lastSignal("skateboard:home")).toEqual({ signal: 0, seconds: 0.08 });
    store.hearSignal(jump);
    expect(store.lastSignal("skateboard:home")).toEqual({ signal: 0, seconds: 0 });
  });

  it("comes under the feet by one key as the ride they had last, unless they sit or hold something else", () => {
    const rider = { id: "github|Me.1", x: 5, y: 7, sittingOnId: null };
    const request = rideUnderFeet(rider, null, "scooter")!;
    expect(TakeThingSchema.parse(request)).toEqual({ type: "take_thing", id: "scooter:github-me-1", x: 5, y: 7, isUsed: true });
    expect(rideOf(request)).toBe("scooter");
    const held = { step: 0, isUsed: true };
    const off = rideUnderFeet(rider, { id: request.id, ...held }, "skateboard")!;
    expect(off).toMatchObject({ type: "use_thing", isUsed: false });
    expect(rideOf(off)).toBeNull();
    expect(rideOf({ type: "take_thing", id: "book:home", x: 5, y: 7, isUsed: true })).toBeNull();
    expect(rideUnderFeet(rider, { id: "book:home", ...held }, "scooter")).toBeNull();
    expect(rideUnderFeet({ ...rider, sittingOnId: "bench" }, null, "scooter")).toBeNull();
    expect(rideUnderFeet(rider, null, null)).toBeNull();
  });
});

describe("putting a guitar down", () => {
  it.each([["leans it on the wall", 0, 1], ["lays it on the table in front, even beside a wall", 0.9, 0]])("%s", (_name, table, upright) => {
    const { stage, world, press } = standWith(["dreadnought"]);
    const wall = new THREE.Mesh(new THREE.BoxGeometry(12, 3, 0.2).translate(HERE.x, 1.5, HERE.z + 1.4));
    const support = createCollider(HERE.x / WORLD_SCALE, (HERE.z + 1.4) / WORLD_SCALE, 6 / WORLD_SCALE, 0.1 / WORLD_SCALE, 3);
    const desk = createCollider(HERE.x / WORLD_SCALE, (HERE.z + 0.55) / WORLD_SCALE, 1 / WORLD_SCALE, 0.4 / WORLD_SCALE, table);
    press("E");
    Object.assign(world, { colliders: [support, desk], supports: [support], surfaceIn: (around: THREE.Box3) => new Surface([wall], around, new Set()), *outlineOf() { return TIP; } });
    press("Q");
    const { at, turn } = stage.loose[0]!.spot;
    expect(new THREE.Vector3(1, 0, 0).applyQuaternion(new THREE.Quaternion(...turn)).y).toBeCloseTo(upright * Math.cos(0.22), 5);
    if (table) expect(at[1]).toBeGreaterThan(table);
  });
});

it("leans the next thing beside the one that already leans there", () => {
  const { store, stage, world, press } = standWith(["dreadnought", "bass_guitar"]);
  const wall = new THREE.Mesh(new THREE.BoxGeometry(12, 3, 0.2).translate(HERE.x, 1.5, HERE.z + 1.4));
  const support = createCollider(HERE.x / WORLD_SCALE, (HERE.z + 1.4) / WORLD_SCALE, 6 / WORLD_SCALE, 0.1 / WORLD_SCALE, 3);
  Object.assign(world, { colliders: [support], supports: [support], surfaceIn: (around: THREE.Box3) => new Surface([wall], around, new Set()), *outlineOf() { return TIP; } });
  for (const kind of ["dreadnought", "bass_guitar"]) {
    store.update({ id: `${kind}:home`, step: 0, place: { type: "held", by: "me", isUsed: false } });
    press("Q");
  }
  const [first, second] = stage.loose.map(({ spec, spot }) => collideThing(spec, spot));
  expect(stage.loose.map(({ spot }) => new THREE.Vector3(1, 0, 0).applyQuaternion(new THREE.Quaternion(...spot.turn)).y > 0.9)).toEqual([true, true]);
  expect(first!.some((part) => second!.some((other) => overlap(part, other)))).toBe(false);
});

describe("a guitar somebody else plays", () => {
  const EARSHOT = 16;
  const id = "dreadnought:home";
  const heldBy = (by: string, isUsed: boolean) => ({ id, step: 0, place: { type: "held", by, isUsed } }) as const;

  function listenTo(distance: number) {
    const heard: string[] = [];
    const sounds = { at: ({ x }: AcousticPoint) => ({ isHeard: x < HERE.x + EARSHOT, sing: () => heard.push("sing") }), hush: () => heard.push("hush") } as unknown as OfficeSoundEngine;
    const store = new ThingStore();
    const things = new Things(store, () => undefined, () => sounds, () => undefined, () => null, new BenchStore(() => undefined, () => 0));
    things.listen();
    vi.spyOn(things.bearers, "carriageOf").mockReturnValue({ matrix: new THREE.Matrix4().makeTranslation(HERE.x + distance, 1, HERE.z), motion: AT_REST });
    const { world } = standWith([]);
    things.live(world, CALM_AIR);
    store.update(heldBy("bob", true));
    store.signal({ id, signal: 0 });
    things.live(world, CALM_AIR);
    return { heard, store, things, world };
  }

  it("is heard nearby and not across the town", () => {
    expect(listenTo(3).heard).toEqual(["sing"]);
    expect(listenTo(60).heard).toEqual([]);
  });

  it("falls silent once, as soon as the player lowers it or lets go", () => {
    for (const next of [heldBy("bob", false), { id, step: 0, place: { type: "worn", by: "bob" } } as const]) {
      const { heard, store, things, world } = listenTo(3);
      store.update(next);
      things.live(world, CALM_AIR);
      things.live(world, CALM_AIR);
      expect(heard).toEqual(["sing", "hush"]);
    }
  });
});

describe("between the hands and the ground", () => {
  it("glides instead of jumping, and lies exactly where it was put", () => {
    const { hands, world, stage, press, pass } = standWith(["book"]);
    press("E");
    pass(0);
    expect(hands.putDown(world)).toBe(true);
    stage.refresh(null);
    expect(stage.animate()).toBe(true);
    pass(1_000);
    expect(stage.loose).toHaveLength(1);
    expect(stage.animate()).toBe(false);
  });
});

describe("a flight", () => {
  const throwAt = (vx: number, vy: number, vz: number, colliders: HandsWorld["colliders"], groundAt = (_x: number, _z: number) => 0) =>
    roll({ at: new THREE.Vector3(0, 1.2, 0), turn: new THREE.Quaternion(), velocity: new THREE.Vector3(vx, vy, vz), spin: new THREE.Vector3() }, body, { colliders, hoops: [], rise: 0, groundAt });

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

describe("a frisbee", () => {
  const disc = { type: "disc", radius: 0.14 } as const;
  const launch = (speed: number) => ({ at: new THREE.Vector3(0, 1.1, 0), turn: new THREE.Quaternion(), velocity: new THREE.Vector3(speed * 0.98, speed * 0.2, 0), spin: new THREE.Vector3() });
  const throwAhead = (speed: number, colliders: HandsWorld["colliders"]) =>
    glide(launch(speed), disc, { colliders, rise: 0, groundAt: () => 0 });

  it("stays in the air for longer than a ball, then lies flat on the ground", () => {
    const path = throwAhead(12, []);
    const thrown = roll(launch(12), { ...body, bounce: 0 }, { colliders: [], hoops: [], rise: 0, groundAt: () => 0 });
    const airborne = (spots: readonly ThingSpot[], floor: number) => spots.findIndex(({ at }) => at[1] <= floor + 0.001);
    expect(airborne(path, 0)).toBeGreaterThan(airborne(thrown, body.radius) * 1.8);
    const last = path.at(-1)!;
    expect(last.at[1]).toBe(0);
    expect(Math.hypot(last.turn[0], last.turn[2])).toBeLessThan(0.01);
    expect(Math.hypot(last.at[0], last.at[2])).toBeGreaterThan(12);
    expect(path.length).toBeLessThan(150);
  });

  it("drops at the wall it hits", () => {
    for (const { at } of throwAhead(12, [wallAt(5, 0, 3)])) expect(at[0]).toBeLessThan(5 - 0.1 - disc.radius + 0.02);
  });
});

describe("a crash", () => {
  const bicycle = KINDS.bicycle!;
  const flat = { colliders: [], hoops: [], rise: 0, groundAt: () => 0 };
  const heightOf = ({ turn }: ThingSpot) => new THREE.Vector3(0, 1, 0).applyQuaternion(new THREE.Quaternion(...turn)).y;
  const fall = ({ thing }: Pick<Crash, "thing">, yaw: number, world: Pick<HandsWorld, "colliders" | "hoops" | "rise" | "groundAt"> = flat) =>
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
      const path = fall(hit, 0.6, { colliders: [wall], hoops: [], rise: 0, groundAt: () => -0.2 });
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
    const end = fall({ thing }, 0, { colliders: [createCollider(0, 1.1 / WORLD_SCALE, 6 / WORLD_SCALE, 0.1 / WORLD_SCALE, 3)], hoops: [], rise: 0, groundAt: () => 0 }).at(-1)!;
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
  const lay = (colliders: HandsWorld["colliders"]): ThingSpot => findSpot(spec, spec.rests.put, { x: 0, z: 0, yaw: 0 }, { colliders, rise: 0, groundAt: () => 0 })!;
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
