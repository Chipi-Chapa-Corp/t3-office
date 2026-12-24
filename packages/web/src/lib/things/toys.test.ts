import { createCollider, WORLD_SCALE } from "@t3-office/protocol";
import * as THREE from "three";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { KINDS } from "./catalog.ts";
import { Pavement } from "./effects/pavement.ts";
import { Soaking } from "./effects/soaking.ts";
import { letFly } from "./falling.ts";
import { areas, HERE, standWith, startTheClock, stopTheClock } from "./testing/standWith.ts";
import { Nets } from "./nets.ts";

const OPEN_GROUND = { colliders: [], hoops: [], rise: 0, groundAt: () => 0 };
const person = (x: number, z: number) => new THREE.Vector3(x, 0, z);

beforeEach(stopTheClock);
afterEach(startTheClock);

describe("a water balloon", () => {
  function throwAt(friend: THREE.Vector3) {
    const stand = standWith(["water_balloon"], { people: [friend] });
    stand.press("E");
    stand.press("E", 0);
    return stand;
  }

  it("bursts on whoever stands in its way, once, and is gone", () => {
    const { pass, store, stage, bumps } = throwAt(person(HERE.x, HERE.z + 6));
    for (let i = 0; i < 200; i += 1) pass(16);
    expect(bumps.filter((bump) => bump.endsWith("vanish"))).toEqual(["water_balloon:home vanish"]);
    expect(store.get("water_balloon:home")?.place.type).toBe("gone");
    expect(stage.loose).toEqual([]);
  });

  it("flies on and bursts on the ground behind whoever steps aside", () => {
    const friend = person(HERE.x, HERE.z + 6);
    const { pass, bumps, store } = throwAt(friend);
    const flight = store.get("water_balloon:home")!.place;
    friend.x += 2;
    const seconds = flight.type === "gone" ? (flight.departure!.flight.length - 1) * 0.05 : 0;
    pass(seconds * 1000 - 60);
    expect(bumps.some((bump) => bump.endsWith("vanish"))).toBe(false);
    pass(120);
    expect(bumps.filter((bump) => bump.endsWith("vanish"))).toHaveLength(1);
  });

  it("does not get past a wall", () => {
    const wall = createCollider(HERE.x / WORLD_SCALE, (HERE.z + 3) / WORLD_SCALE, 6 / WORLD_SCALE, 0.1 / WORLD_SCALE, 6);
    const launch = { at: new THREE.Vector3(HERE.x, 1.2, HERE.z), turn: new THREE.Quaternion(), velocity: new THREE.Vector3(0, 3, 9), spin: new THREE.Vector3(1, 0, 0) };
    const path = letFly(KINDS.water_balloon!, launch, { ...OPEN_GROUND, colliders: [wall] });
    expect(path.at(-1)!.at[2]).toBeLessThan(HERE.z + 3);
    expect(path.at(-1)!.at[1]).toBeGreaterThan(0.5);
  });

  it("soaks whoever is close, spares those further away and under an umbrella, and clothes dry again", () => {
    const soaking = new Soaking();
    const people = [["hit", person(0, 0)], ["beside", person(0.9, 0)], ["far", person(3, 0)], ["sheltered", person(0.2, 0)]] as const;
    soaking.splash(new THREE.Vector3(0, 1.2, 0.2), people, ({ x }) => x === 0.2, 10);
    const wetness = (after: number) => people.map(([id]) => soaking.wetnessOf(id, 10 + after));
    const [hit, beside, far, sheltered] = wetness(0);
    expect(hit).toBe(1);
    expect(beside).toBeGreaterThan(0);
    expect(beside).toBeLessThan(hit!);
    expect([far, sheltered]).toEqual([0, 0]);
    expect(wetness(10)[0]).toBeLessThan(0.8);
    expect(wetness(60)).toEqual([0, 0, 0, 0]);
  });

  it("gets everybody wet who stays out in the rain, never as wet as a water balloon, and nobody under cover", () => {
    const soaking = new Soaking();
    const people = [["outside", person(0, 0)], ["inside", person(1, 0)]] as const;
    const rainFor = (from: number, seconds: number) => {
      for (let now = from; now < from + seconds; now += 0.1) soaking.rainOn(people, (_at, id) => id === "inside", 1, now, 0.1);
      return people.map(([id]) => soaking.wetnessOf(id, from + seconds));
    };
    const [soon] = rainFor(0, 5);
    const [late, inside] = rainFor(5, 60);
    expect(soon).toBeGreaterThan(0.1);
    expect(late).toBeGreaterThan(soon!);
    expect(late).toBeLessThan(0.9);
    expect(inside).toBe(0);
  });
});

describe("a paper plane", () => {
  const fly = (velocity: THREE.Vector3, colliders = OPEN_GROUND.colliders as ReturnType<typeof createCollider>[]) =>
    letFly(KINDS.paper_plane!, { at: new THREE.Vector3(0, 1.35, 0), turn: new THREE.Quaternion(), velocity, spin: new THREE.Vector3() }, { ...OPEN_GROUND, colliders });
  const up = new THREE.Vector3();
  const isUpsideDown = ({ turn }: { turn: readonly [number, number, number, number] }) => up.set(0, 1, 0).applyQuaternion(new THREE.Quaternion(...turn)).y < -0.5;

  it("glides far and slowly, and comes down flat", () => {
    const path = fly(new THREE.Vector3(0, 1.4, 5.2));
    const last = path.at(-1)!;
    expect(Math.hypot(last.at[0], last.at[2])).toBeGreaterThan(10);
    expect(path.length * 0.05).toBeGreaterThan(3);
    expect(last.at[1]).toBe(0);
    expect(up.set(0, 1, 0).applyQuaternion(new THREE.Quaternion(...last.turn)).y).toBeCloseTo(1, 3);
    expect(path.some(isUpsideDown)).toBe(false);
  });

  it("loops the loop when somebody throws it on the run", () => {
    expect(fly(new THREE.Vector3(0, 2.5, 9)).some(isUpsideDown)).toBe(true);
  });

  it.each([[0, 1.4, 5.2], [0, 2.5, 9], [3, 3, 10], [0, 8, 9], [0, -3, 11]])("always comes down before its flight is over, thrown at %s %s %s", (...velocity) => {
    const path = fly(new THREE.Vector3(...velocity));
    expect(path.length).toBeLessThanOrEqual(160);
    expect(path.at(-1)!.at[1]).toBe(0);
  });

  it("drops at a wall and stays on its near side", () => {
    const wall = createCollider(0, 4 / WORLD_SCALE, 10 / WORLD_SCALE, 0.1 / WORLD_SCALE, 6);
    const path = fly(new THREE.Vector3(0, 1, 5), [wall]);
    expect(Math.max(...path.map(({ at }) => at[2]))).toBeLessThan(4);
    expect(path.at(-1)!.at[1]).toBe(0);
  });

  it("carries what was written on it to whoever holds it next", () => {
    const { press, hands, world, store, sent } = standWith(["paper_plane", "apple"]);
    expect(hands.isWritable(world)).toBe(false);
    press("E");
    expect(hands.hint(world, Infinity)?.keys).toContainEqual(["R", "Write on it"]);
    hands.write("Lunch?", world);
    expect(sent.at(-1)).toEqual({ type: "write_thing", id: "paper_plane:home", note: "Lunch?" });
    press("E", 10_000);
    const { note, step, place } = store.get("paper_plane:home")!;
    expect(place.type).toBe("left");
    store.update({ id: "paper_plane:home", step, note, place: { type: "held", by: "me", isUsed: false } });
    expect(hands.hint(world, Infinity)).toMatchObject({ note: "Lunch?" });
  });
});

describe("chalk on the pavement", () => {
  const walk = (pavement: Pavement, metres: number, from = 0) => {
    for (let z = 0; z <= metres; z += 0.03) pavement.draw("chalk:one", new THREE.Vector3(0, 0, from + z));
  };

  it("draws where its tip goes, and nothing between two places when it is lifted or carried off", () => {
    const pavement = new Pavement();
    walk(pavement, 2);
    const drawn = pavement.strokes.length;
    expect(drawn).toBeGreaterThan(60);
    pavement.lift("chalk:one");
    walk(pavement, 1, 2.5);
    pavement.draw("chalk:one", new THREE.Vector3(9, 0, 9));
    expect(pavement.strokes.length).toBeGreaterThan(drawn);
    expect(pavement.strokes.filter(({ at }) => (at.z > 2.05 && at.z < 2.45) || at.x > 1)).toEqual([]);
  });

  it("wears off, sooner in the rain and at once where water spills", () => {
    const after = (rain: number, seconds: number) => {
      const pavement = new Pavement();
      walk(pavement, 2);
      pavement.update(seconds, rain, seconds);
      return pavement.strokes.length;
    };
    expect(after(0, 120)).toBeGreaterThan(0);
    expect(after(1, 120)).toBe(0);
    expect(after(0, 600)).toBe(0);
    const pavement = new Pavement();
    walk(pavement, 2);
    pavement.spill(new THREE.Vector3(0, 0, 1), 0.5);
    pavement.update(10, 0, 10);
    expect(pavement.strokes.some(({ at }) => Math.abs(at.z - 1) < 0.4)).toBe(false);
    expect(pavement.strokes.some(({ at }) => at.z < 0.2)).toBe(true);
  });
});

describe("a boombox", () => {
  it("goes through its tunes, falls silent after the last, and plays on where it is put down", () => {
    const { press, stage, store, hands, world } = standWith(["boombox"]);
    const use = KINDS.boombox!.use;
    const tunes = use.type === "tune" ? use.tunes : [];
    press("E");
    expect(stage.playing).toEqual([]);
    for (const tune of tunes) {
      press("E");
      expect(stage.playing.map((playing) => playing.tune)).toEqual([tune]);
    }
    expect(hands.hint(world, Infinity)?.keys[0]).toEqual(["E", "Turn off"]);
    press("E");
    expect(stage.playing).toEqual([]);
    press("E");
    press("Q");
    expect(store.get("boombox:home")?.place.type).toBe("left");
    expect(stage.playing.map(({ tune }) => tune)).toEqual([tunes[0]]);
  });
});

it("gives a toy behind glass only to whoever won it, and puts down what was in the hands", () => {
  const { stage, store, hands, world, press, pass } = standWith(["apple"]);
  const prize = "plush_bear:claw_machine-1-2";
  stage.settle([{ id: "apple:home", x: HERE.x, y: 0, z: HERE.z + 0.6, rotY: 0 }, { id: prize, x: HERE.x, y: 0.7, z: HERE.z + 0.4, rotY: 0 }], areas, [], new Nets([]));
  press("E");
  expect(store.heldBy("me")?.id).toBe("apple:home");
  hands.receive(prize, world);
  pass(1000);
  expect(store.heldBy("me")?.id).toBe(prize);
  expect(store.get("apple:home")?.place.type).toBe("left");
  press("Q");
  expect(store.heldBy("me")).toBeNull();
  press("Q");
  expect(store.heldBy("me")).not.toBeNull();
});

describe("an instant camera", () => {
  it("takes one photo per press, not faster than it prints, and turns around for a self-portrait", () => {
    const { press, pass, store, stage, hands, world, sent } = standWith(["instant_camera"]);
    const steps = () => store.get("instant_camera:home")!.step;
    press("E");
    press("E", 100);
    press("E", 100);
    expect(steps()).toBe(1);
    press("E", 3_000);
    press("E", 3_000);
    expect(steps()).toBe(2);
    expect(hands.pressSignal("KeyR", world)).toBe(true);
    expect(store.heldBy("me")?.isUsed).toBe(true);
    press("E", 3_000);
    expect(store.heldBy("me")).toMatchObject({ isUsed: true, step: 3 });
    press("Q");
    expect(store.heldBy("me")?.isUsed).toBe(false);

    hands.print("/9j/AAAA", world);
    expect(sent.at(-1)).toMatchObject({ type: "snap_thing", id: "instant_camera:home" });
    pass(8_000);
    const [x, y, z] = stage.loose.find(({ id }) => id.startsWith("photo:"))!.spot.at;
    expect(Math.hypot(x - HERE.x, z - HERE.z)).toBeLessThan(2);
    expect(y).toBeLessThan(0.05);
  });
});

describe("a burning sparkler", () => {
  it("draws one figure after another, and only once the last one is finished", () => {
    const { press, pass, hands, world, sent, store } = standWith(["sparkler"]);
    press("E");
    expect(hands.pressSignal("KeyR", world)).toBe(false);
    press("E");
    const figures = () => sent.flatMap((request) => (request.type === "signal_thing" ? [request.signal] : []));
    const draw = () => {
      const before = sent.length;
      hands.pressSignal("KeyR", world);
      for (const request of sent.slice(before)) if (request.type === "signal_thing") store.signal(request);
    };
    draw();
    pass(500);
    draw();
    expect(figures()).toEqual([0]);
    pass(4_000);
    draw();
    expect(figures()).toEqual([0, 1]);
  });

  it("moves its tip smoothly through every figure and never out of arm's reach", () => {
    const { use } = KINDS.sparkler!;
    const { figures, hold } = (use.type === "raise" ? use.draws : undefined)!;
    for (let figure = 0; figure < figures; figure += 1) {
      const tips = Array.from({ length: 201 }, (_, i) => {
        const { at, turn } = hold(figure, i / 200);
        return new THREE.Vector3(0, 0, 0.1).applyEuler(new THREE.Euler(...turn, "YXZ")).add(new THREE.Vector3(...at));
      });
      const steps = tips.slice(1).map((tip, i) => tip.distanceTo(tips[i]!));
      expect(Math.max(...steps)).toBeLessThan(0.09);
      const box = new THREE.Box3().setFromPoints(tips).getSize(new THREE.Vector3());
      expect(Math.min(box.x, box.y)).toBeGreaterThan(0.5);
      expect(Math.max(box.x, box.y)).toBeLessThan(1);
    }
  });
});
